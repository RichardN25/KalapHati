/**
 * Gemini Receipt Extraction Service
 * Uses Google Gemini API to parse physical receipt images with built-in Rate Limiting.
 */

import { getSession } from './storage'
import { checkDbAiRateLimit, recordDbAiScan } from './supabase'

// Candidate models in order of preference
const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash'
]

// Rate Limiter Constants
const RATE_LIMIT_STORAGE_KEY = 'kalaphati_ai_scan_rate_limit'
const MIN_COOLDOWN_MS = 6000 // 6 seconds cooldown between scans
const WINDOW_MS = 10 * 60 * 1000 // 10 minutes sliding window
const MAX_SCANS_PER_WINDOW = 5 // Maximum 5 scans per 10 minutes

/**
 * Check rate limit before executing scan request
 */
export function checkRateLimit() {
  try {
    const rawData = localStorage.getItem(RATE_LIMIT_STORAGE_KEY)
    const history = rawData ? JSON.parse(rawData) : []
    const now = Date.now()

    // 1. Check minimum cooldown from last scan
    if (history.length > 0) {
      const lastScanTime = history[history.length - 1]
      const timeSinceLast = now - lastScanTime
      if (timeSinceLast < MIN_COOLDOWN_MS) {
        const secondsLeft = Math.ceil((MIN_COOLDOWN_MS - timeSinceLast) / 1000)
        return {
          allowed: false,
          error: `Please wait ${secondsLeft} second${secondsLeft > 1 ? 's' : ''} before scanning another receipt.`
        }
      }
    }

    // 2. Filter scans within sliding window (10 mins)
    const recentScans = history.filter((timestamp) => now - timestamp < WINDOW_MS)

    if (recentScans.length >= MAX_SCANS_PER_WINDOW) {
      const oldestInWindow = recentScans[0]
      const minutesLeft = Math.ceil((WINDOW_MS - (now - oldestInWindow)) / 60000)
      return {
        allowed: false,
        error: `AI scan limit reached (${MAX_SCANS_PER_WINDOW} scans per 10 mins). Please wait ${minutesLeft} minute${minutesLeft > 1 ? 's' : ''} before trying again.`
      }
    }

    return { allowed: true }
  } catch (err) {
    return { allowed: true }
  }
}

/**
 * Record a scan initiation in rate limit history
 */
export function recordRateLimitScan() {
  try {
    const rawData = localStorage.getItem(RATE_LIMIT_STORAGE_KEY)
    const history = rawData ? JSON.parse(rawData) : []
    const now = Date.now()
    const recentScans = history.filter((timestamp) => now - timestamp < WINDOW_MS)
    recentScans.push(now)
    localStorage.setItem(RATE_LIMIT_STORAGE_KEY, JSON.stringify(recentScans))
  } catch (err) {
    console.error('Failed to record rate limit scan:', err)
  }
}

/**
 * Get Gemini API key from environment variable
 */
export function getGeminiApiKey() {
  return import.meta.env.VITE_GEMINI_API_KEY || ''
}

/**
 * Convert a File object or Data URL to base64 string and mime type
 */
export function fileToBase64(fileOrDataUrl) {
  return new Promise((resolve, reject) => {
    if (typeof fileOrDataUrl === 'string' && fileOrDataUrl.startsWith('data:')) {
      const parts = fileOrDataUrl.split(',')
      const mimeMatch = parts[0].match(/:(.*?);/)
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg'
      const base64Data = parts[1]
      resolve({ base64Data, mimeType })
      return
    }

    if (fileOrDataUrl instanceof Blob || fileOrDataUrl instanceof File) {
      const reader = new FileReader()
      reader.onload = () => {
        const result = reader.result
        const parts = result.split(',')
        const mimeType = fileOrDataUrl.type || 'image/jpeg'
        const base64Data = parts[1]
        resolve({ base64Data, mimeType })
      }
      reader.onerror = (err) => reject(err)
      reader.readAsDataURL(fileOrDataUrl)
      return
    }

    reject(new Error('Invalid image input format.'))
  })
}

/**
 * Extract receipt data using Gemini API with rate limiting & candidate fallback
 */
export async function parseReceiptWithGemini(fileOrDataUrl, candidateIndex = 0) {
  const apiKey = getGeminiApiKey()
  if (!apiKey) {
    throw new Error('Gemini API key is not configured. Please set VITE_GEMINI_API_KEY in your environment (.env) file.')
  }

  // Enforce rate limiter on initial scan attempt (DB backed per user, fallback to local storage)
  if (candidateIndex === 0) {
    const session = getSession()
    const userId = session?.userId

    if (userId) {
      const dbCheck = await checkDbAiRateLimit(userId)
      if (!dbCheck.allowed) {
        throw new Error(dbCheck.error)
      }
    } else {
      const localCheck = checkRateLimit()
      if (!localCheck.allowed) {
        throw new Error(localCheck.error)
      }
    }
  }

  const { base64Data, mimeType } = await fileToBase64(fileOrDataUrl)

  const promptText = `
You are a highly accurate physical receipt scanner. Extract transaction details from the provided receipt image.

Return ONLY a valid JSON object matching the following structure:
{
  "merchant": "Store or Restaurant Name (e.g. Starbucks, Jollibee, Savemore)",
  "items": [
    {
      "name": "Item description",
      "price": 123.45
    }
  ],
  "serviceCharge": 0.00,
  "total": 123.45,
  "confidence": 0.95
}

Rules:
1. Extract individual item names and prices. Exclude SUBTOTAL, TOTAL, TAX, and CASH/CHANGE lines from the items list.
2. If there is a separate Service Charge, Delivery Fee, Tax, or Tip, extract its total numerical amount into "serviceCharge".
3. Ensure all prices are numbers (e.g. 150.00, not "PHP 150").
4. If merchant name is unclear, set merchant to "Receipt Expense".
5. Do not include markdown code block syntax (like \`\`\`json). Return raw JSON only.
`

  const targetModel = MODEL_CANDIDATES[candidateIndex] || MODEL_CANDIDATES[0]
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${apiKey}`

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data
            }
          },
          {
            text: promptText
          }
        ]
      }
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1
    }
  }

  // Record rate limit scan timestamp when initiating network call
  if (candidateIndex === 0) {
    const session = getSession()
    if (session?.userId) {
      recordDbAiScan(session.userId)
    }
    recordRateLimitScan()
  }

  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    })
  } catch (netErr) {
    throw new Error('Network error connecting to Gemini API. Please check your internet connection.')
  }

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}))
    const msg = errorJson.error?.message || `Gemini API returned status ${response.status}`

    // If model name is not found (404), auto-fallback to next candidate model
    if (response.status === 404 && candidateIndex < MODEL_CANDIDATES.length - 1) {
      console.warn(`Model ${targetModel} returned 404. Trying candidate ${MODEL_CANDIDATES[candidateIndex + 1]}...`)
      return parseReceiptWithGemini(fileOrDataUrl, candidateIndex + 1)
    }

    throw new Error(msg)
  }

  const responseData = await response.json()
  const textResult = responseData.candidates?.[0]?.content?.parts?.[0]?.text

  if (!textResult) {
    throw new Error('Gemini did not return any readable text for this receipt image.')
  }

  // Clean output if needed
  let cleanedText = textResult.trim()
  if (cleanedText.startsWith('```json')) {
    cleanedText = cleanedText.replace(/^```json\s*/i, '').replace(/\s*```$/, '')
  } else if (cleanedText.startsWith('```')) {
    cleanedText = cleanedText.replace(/^```\s*/, '').replace(/\s*```$/, '')
  }

  try {
    const parsed = JSON.parse(cleanedText)

    // Format and sanitize output
    const items = (parsed.items || []).map((item) => ({
      name: item.name ? String(item.name).trim() : 'Item',
      price: Math.abs(parseFloat(item.price) || 0)
    })).filter((i) => i.price >= 0 && i.name)

    return {
      merchant: parsed.merchant ? String(parsed.merchant).trim() : 'Receipt Expense',
      items: items.length > 0 ? items : [{ name: 'Scanned Item', price: Math.abs(parseFloat(parsed.total) || 0) }],
      serviceCharge: Math.max(0, parseFloat(parsed.serviceCharge) || 0),
      total: Math.max(0, parseFloat(parsed.total) || 0),
      confidence: parsed.confidence || 0.9
    }
  } catch (parseErr) {
    console.error('Failed to parse Gemini JSON response:', cleanedText)
    throw new Error('Failed to structure the receipt data. Please ensure the image is a clear receipt.')
  }
}
