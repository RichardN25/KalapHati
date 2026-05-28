import { useState, useEffect, useRef } from 'react'
import QRCode from 'qrcode'
import Modal from '../ui/Modal'
import { getInviteUrl } from '../../lib/constants'

/**
 * ShareGroupModal — matches Stitch "share_group_modal_splitequity" screen.
 * Shows a QR code + copyable invite link for the group.
 */
export default function ShareGroupModal({ isOpen, onClose, group }) {
  const canvasRef = useRef(null)
  const [copied, setCopied] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)
  const inviteUrl = group ? getInviteUrl(group.code) : ''

  // Generate QR code onto canvas whenever the modal opens or group changes
  useEffect(() => {
    if (!isOpen || !group || !canvasRef.current) return
    QRCode.toCanvas(canvasRef.current, inviteUrl, {
      width: 200,
      margin: 2,
      color: { dark: '#a63b00', light: '#fff8f5' },
    }).catch(console.error)
  }, [isOpen, group, inviteUrl])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // Fallback: select the input text
      document.getElementById('invite-link-input')?.select()
    }
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(group.code)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 2000)
    } catch (e) {
      console.error(e)
    }
  }

  if (!group) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Share Group - ${group.name}`}
      size="md"
    >
      <div className="modal-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <p style={{ fontSize: '14px', color: 'var(--color-secondary)', textAlign: 'center', lineHeight: '1.5' }}>
          Scan the QR code or copy the link below to invite<br/>friends to this group.
        </p>

        {/* QR Code */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div style={{ padding: '8px', border: '1px solid var(--color-surface-container)', borderRadius: '16px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <canvas ref={canvasRef} style={{ display: 'block', borderRadius: '12px' }} />
          </div>
        </div>

        {/* Group code badge */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '-8px' }}>
          <span style={{ fontSize: '12px', color: 'var(--color-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Group Code</span>
          <button
            type="button"
            onClick={handleCopyCode}
            title="Click to copy Group Code"
            style={{
              padding: '4px 12px',
              backgroundColor: copiedCode ? 'var(--color-success-container)' : 'var(--color-primary-fixed)',
              color: copiedCode ? 'var(--color-success)' : 'var(--color-primary)',
              fontWeight: 600,
              fontSize: '14px',
              borderRadius: '9999px',
              letterSpacing: '0.1em',
              border: 'none',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s',
              outline: 'none'
            }}
            onMouseEnter={(e) => {
              if (!copiedCode) e.currentTarget.style.backgroundColor = '#ffd1be'
            }}
            onMouseLeave={(e) => {
              if (!copiedCode) e.currentTarget.style.backgroundColor = 'var(--color-primary-fixed)'
            }}
          >
            <span>{group.code}</span>
            <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
              {copiedCode ? 'check' : 'content_copy'}
            </span>
          </button>
        </div>

        {/* Invite link */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <label style={{ fontSize: '12px', color: 'var(--color-on-surface)', fontWeight: 500 }}>
            Invite Link
          </label>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              id="invite-link-input"
              type="text"
              readOnly
              value={inviteUrl}
              className="modal-input"
              style={{ paddingRight: '120px' }}
            />
            <button
              onClick={handleCopy}
              style={{
                position: 'absolute',
                right: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 16px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                border: copied ? '1px solid var(--color-success)' : '1px solid var(--color-primary-container)',
                backgroundColor: 'var(--color-surface-container-lowest)',
                color: copied ? 'var(--color-success)' : 'var(--color-primary-container)',
                transition: 'all 0.2s'
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                {copied ? 'check' : 'content_copy'}
              </span>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

      </div>
    </Modal>
  )
}
