import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { getGeminiApiKey, parseReceiptWithGemini } from '../../lib/gemini'

export default function ReceiptScannerModal({ isOpen, onClose, onApplyReceipt }) {
  // Image source states
  const [imageSrc, setImageSrc] = useState(null)
  const [isCameraActive, setIsCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const videoRef = useRef(null)
  const fileInputRef = useRef(null)

  // Scanning & Extraction states
  const [scanning, setScanning] = useState(false)
  const [scanStep, setScanStep] = useState('')
  const [scanError, setScanError] = useState('')

  // Extracted data preview/editing
  const [extractedData, setExtractedData] = useState(null)

  useEffect(() => {
    if (isOpen) {
      setImageSrc(null)
      setIsCameraActive(false)
      setScanning(false)
      setScanError('')
      setExtractedData(null)
      setCameraError('')
    } else {
      stopCamera()
    }
  }, [isOpen])

  // Clean up camera stream on unmount
  useEffect(() => {
    return () => {
      stopCamera()
    }
  }, [])

  function startCamera() {
    setCameraError('')
    setIsCameraActive(true)
    setImageSrc(null)
    setExtractedData(null)

    navigator.mediaDevices?.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
    })
      .then((stream) => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => { })
        }
      })
      .catch((err) => {
        console.error('Camera access error:', err)
        setCameraError('Unable to access device camera. Please check camera permissions or upload an image file instead.')
        setIsCameraActive(false)
      })
  }

  function stopCamera() {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks()
      tracks.forEach((track) => track.stop())
      videoRef.current.srcObject = null
    }
    setIsCameraActive(false)
  }

  function capturePhoto() {
    if (!videoRef.current) return

    const canvas = document.createElement('canvas')
    const video = videoRef.current
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 720

    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9)
    setImageSrc(dataUrl)
    stopCamera()
  }

  function handleFileSelect(e) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setScanError('Please select a valid image file (JPG, PNG, WebP).')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      setImageSrc(reader.result)
      setScanError('')
      setCameraError('')
      setExtractedData(null)
      stopCamera()
    }
    reader.readAsDataURL(file)
  }

  async function handleStartScan() {
    if (!imageSrc) {
      setScanError('Please capture or upload a receipt photo first.')
      return
    }

    if (!getGeminiApiKey()) {
      setScanError('Gemini API key is not configured. Please set VITE_GEMINI_API_KEY in your environment (.env) file.')
      return
    }

    setScanning(true)
    setScanError('')
    setScanStep('Sending image to Gemini AI...')

    try {
      const stepTimer1 = setTimeout(() => {
        setScanStep('Analyzing receipt items and amounts...')
      }, 1200)

      const result = await parseReceiptWithGemini(imageSrc)
      clearTimeout(stepTimer1)

      setExtractedData(result)
    } catch (err) {
      setScanError(err.message || 'Failed to analyze receipt image.')
    } finally {
      setScanning(false)
    }
  }

  function handleApply() {
    if (!extractedData) return
    onApplyReceipt(extractedData)
    onClose()
  }

  function handleUpdateExtractedItem(index, field, value) {
    if (!extractedData) return
    const newItems = [...extractedData.items]
    newItems[index] = { ...newItems[index], [field]: value }
    setExtractedData({ ...extractedData, items: newItems })
  }

  function handleAddExtractedItem() {
    if (!extractedData) return
    setExtractedData({
      ...extractedData,
      items: [...extractedData.items, { name: '', price: 0 }]
    })
  }

  function handleRemoveExtractedItem(index) {
    if (!extractedData || extractedData.items.length <= 1) return
    setExtractedData({
      ...extractedData,
      items: extractedData.items.filter((_, i) => i !== index)
    })
  }

  if (!isOpen) return null

  const itemsSum = (extractedData?.items || []).reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0)
  const calcTotal = itemsSum + (parseFloat(extractedData?.serviceCharge) || 0)

  return createPortal(
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="AI Receipt Scanner">
      <div className="modal-backdrop" onClick={onClose} />

      <div className="lem-panel animate-scale-in" style={{ maxWidth: '580px', width: '92%' }}>

        {/* Header */}
        <header className="lem-header" style={{ background: 'linear-gradient(135deg, #fff5ee 0%, #ffffff 100%)' }}>
          <div className="lem-header-left">
            <div className="lem-header-icon" style={{ background: 'var(--color-primary-container)', color: '#fff' }}>
              <span className="material-symbols-outlined">center_focus_weak</span>
            </div>
            <div>
              <h2 className="text-headline-md" style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: 'var(--color-on-surface)' }}>
                AI Receipt Scanner
              </h2>
              <p className="lem-header-sub">
                Instant transaction extraction
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="modal-close-btn" aria-label="Close">
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="lem-body" style={{ gap: '20px', padding: '20px' }}>

          {/* Errors */}
          {!extractedData && (scanError || cameraError) && (
            <div className="lem-error" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="material-symbols-outlined" style={{ flexShrink: 0 }}>error</span>
                <p style={{ margin: 0 }}>{scanError || cameraError}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScanError('')
                  setCameraError('')
                }}
                style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', opacity: 0.8, padding: '2px', display: 'flex', flexShrink: 0 }}
                title="Dismiss error"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>close</span>
              </button>
            </div>
          )}

          {/* Capture / Upload Area */}
          {!extractedData && (
            <div className="lem-section">
              {isCameraActive ? (
                /* Live Camera Stream */
                <div style={{ position: 'relative', borderRadius: '16px', overflow: 'hidden', background: '#000', aspectRatio: '4/3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />

                  {/* Camera overlay guide */}
                  <div style={{ position: 'absolute', inset: '16px', border: '2px dashed rgba(255,255,255,0.7)', borderRadius: '12px', pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <p style={{ color: '#fff', fontSize: '12px', background: 'rgba(0,0,0,0.6)', padding: '4px 10px', borderRadius: '20px', textShadow: '0 1px 2px rgba(0,0,0,0.8)' }}>
                      Position receipt within rectangle
                    </p>
                  </div>

                  {/* Camera controls overlay */}
                  <div style={{ position: 'absolute', bottom: '16px', left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: '16px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={stopCamera}
                      style={{ background: 'rgba(0,0,0,0.6)', color: '#fff', border: 'none', width: '40px', height: '40px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      title="Cancel Camera"
                    >
                      <span className="material-symbols-outlined">close</span>
                    </button>

                    <button
                      type="button"
                      onClick={capturePhoto}
                      style={{ width: '60px', height: '60px', borderRadius: '50%', background: '#fff', border: '4px solid var(--color-primary-container)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(0,0,0,0.4)' }}
                      title="Capture Photo"
                    >
                      <span style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'var(--color-primary-container)' }} />
                    </button>
                  </div>
                </div>
              ) : imageSrc ? (
                /* Image Preview Mode */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ position: 'relative', borderRadius: '16px', overflow: 'hidden', background: '#1c1b1c', maxHeight: '280px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                    <img src={imageSrc} alt="Receipt preview" style={{ maxWidth: '100%', maxHeight: '280px', objectFit: 'contain' }} />

                    {/* Scanning animation overlay */}
                    {scanning && (
                      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', color: '#fff' }}>
                        {/* Laser line animation */}
                        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: 'var(--color-primary-container)', boxShadow: '0 0 15px #ff5f00, 0 0 30px #ff5f00', animation: 'slide-up 1.8s infinite alternate ease-in-out' }} />

                        <div className="lem-spinner" style={{ width: '32px', height: '32px', borderTopColor: 'var(--color-primary-container)' }} />
                        <p style={{ fontSize: '14px', fontWeight: 600, color: '#fff', margin: 0 }}>{scanStep}</p>
                        <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.7)', margin: 0 }}>Processing</p>
                      </div>
                    )}
                  </div>

                  {!scanning && (
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setImageSrc(null)}
                        className="lem-toggle-btn"
                        style={{ padding: '8px 16px', fontSize: '13px' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>refresh</span>
                        Retake / Change Photo
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* Empty Upload / Camera Choose State */
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <button
                    type="button"
                    onClick={startCamera}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '24px 16px', background: 'var(--color-surface-container-low)', border: '2px dashed var(--color-outline-variant)', borderRadius: '16px', cursor: 'pointer', transition: 'all 0.2s' }}
                    className="hover:border-primary"
                  >
                    <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'rgba(255,95,0,0.1)', color: 'var(--color-primary-container)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: '28px' }}>photo_camera</span>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <p style={{ fontSize: '14px', fontWeight: 700, margin: 0, color: 'var(--color-on-surface)' }}>Use Camera</p>
                      <p style={{ fontSize: '11px', color: 'var(--color-secondary)', margin: '2px 0 0' }}>Take photo of receipt</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '24px 16px', background: 'var(--color-surface-container-low)', border: '2px dashed var(--color-outline-variant)', borderRadius: '16px', cursor: 'pointer', transition: 'all 0.2s' }}
                    className="hover:border-primary"
                  >
                    <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'rgba(255,95,0,0.1)', color: 'var(--color-primary-container)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: '28px' }}>upload_file</span>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <p style={{ fontSize: '14px', fontWeight: 700, margin: 0, color: 'var(--color-on-surface)' }}>Upload Photo</p>
                      <p style={{ fontSize: '11px', color: 'var(--color-secondary)', margin: '2px 0 0' }}>Select image file</p>
                    </div>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    style={{ display: 'none' }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Extracted Data Review Form */}
          {extractedData && (
            <div className="lem-section animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#dcfce7', padding: '10px 14px', borderRadius: '12px', color: '#166534' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>check_circle</span>
                  <span style={{ fontSize: '13px', fontWeight: 600 }}>Receipt parsed successfully!</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExtractedData(null)
                    setImageSrc(null)
                  }}
                  style={{ background: 'none', border: 'none', color: '#166534', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Rescan
                </button>
              </div>

              {/* Merchant Title */}
              <div className="lem-field">
                <label className="lem-label">Extracted Title / Merchant</label>
                <input
                  type="text"
                  className="lem-item-input"
                  value={extractedData.merchant}
                  onChange={(e) => setExtractedData({ ...extractedData, merchant: e.target.value })}
                  style={{ fontWeight: 600, fontSize: '15px' }}
                />
              </div>

              {/* Extracted Items */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span className="lem-label" style={{ margin: 0 }}>Items ({extractedData.items.length})</span>
                  <button
                    type="button"
                    onClick={handleAddExtractedItem}
                    className="lem-add-item-btn"
                  >
                    <span className="material-symbols-outlined">add_circle</span>
                    Add Item
                  </button>
                </div>

                <div className="lem-items-list" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                  {extractedData.items.map((item, idx) => (
                    <div key={idx} className="lem-item-row" style={{ padding: '6px 8px' }}>
                      <input
                        type="text"
                        className="lem-item-input"
                        placeholder="Item description"
                        value={item.name}
                        onChange={(e) => handleUpdateExtractedItem(idx, 'name', e.target.value)}
                      />
                      <div className="lem-item-price-cell">
                        <span className="lem-currency">₱</span>
                        <input
                          type="number"
                          step="0.01"
                          className="lem-price-input"
                          value={item.price}
                          onChange={(e) => handleUpdateExtractedItem(idx, 'price', e.target.value)}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveExtractedItem(idx)}
                        disabled={extractedData.items.length === 1}
                        className="lem-delete-btn"
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Service Charge / Tax */}
              <div className="lem-item-row" style={{ background: 'var(--color-surface-container-low)', padding: '10px 12px', borderRadius: '12px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-on-surface)' }}>Service Charge / Tax</span>
                <div className="lem-item-price-cell">
                  <span className="lem-currency">₱</span>
                  <input
                    type="number"
                    step="0.01"
                    className="lem-price-input"
                    value={extractedData.serviceCharge}
                    onChange={(e) => setExtractedData({ ...extractedData, serviceCharge: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              {/* Summary Total */}
              <div className="lem-total-card" style={{ padding: '14px 20px' }}>
                <div>
                  <p className="lem-total-label">Parsed Total Amount</p>
                  <p className="lem-total-value">₱{calcTotal.toFixed(2)}</p>
                </div>
                <div className="lem-total-icon">
                  <span className="material-symbols-outlined">receipt</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="lem-footer">
          <button type="button" onClick={onClose} className="lem-btn-cancel">
            Cancel
          </button>

          {extractedData ? (
            <button
              type="button"
              onClick={handleApply}
              className="lem-btn-save"
            >
              <span className="material-symbols-outlined">check_circle</span>
              Apply to Expense Form
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartScan}
              disabled={!imageSrc || scanning}
              className="lem-btn-save"
            >
              {scanning ? (
                <>
                  <span className="lem-spinner" />
                  Scanning…
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined">auto_awesome</span>
                  Scan Receipt
                </>
              )}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body
  )
}
