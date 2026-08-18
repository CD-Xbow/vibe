import React, { useState, useEffect } from "react"

export default function App() {
  const [title, setTitle] = useState("")
  const [header, setHeader] = useState("")
  const [content, setContent] = useState("")
  const [previewHTML, setPreviewHTML] = useState(null)
  const [error, setError] = useState(null)

  const POPUP_BLOCKED = "Couldn't open the print window — allow pop-ups for this site and try again."

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const fileUrl = params.get('file')

    if (fileUrl) {
      fetch(fileUrl)
        .then(response => {
          if (!response.ok) throw new Error(`server responded ${response.status}`)
          return response.blob()
        })
        .then(blob => {
          const url = URL.createObjectURL(blob)
          const printWindow = window.open(url, '_blank')
          if (printWindow) {
            printWindow.addEventListener('load', () => {
              printWindow.print()
              setTimeout(() => URL.revokeObjectURL(url), 1000)
            })
          } else {
            URL.revokeObjectURL(url)
            setError(POPUP_BLOCKED)
          }
        })
        .catch(err => setError(`Couldn't load ${fileUrl}: ${err?.message || "unknown error"}`))
    }
  }, [])

  const handleFileUpload = (e) => {
    const file = e.target.files[0]
    // clear the input so picking the same file again still fires a change event
    e.target.value = ""
    if (file) {
      setError(null)
      const fileURL = URL.createObjectURL(file)
      const printWindow = window.open(fileURL, '_blank')
      if (printWindow) {
        printWindow.addEventListener('load', () => {
          printWindow.print()
          setTimeout(() => URL.revokeObjectURL(fileURL), 1000)
        })
      } else {
        URL.revokeObjectURL(fileURL)
        setError(POPUP_BLOCKED)
      }
    }
  }

  const escapeHTML = (value) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")

  const generatePrintHTML = (jobTitle, jobHeader, jobContent) => {
    const lines = jobContent.split('\n')
    const linesPerPage = 45
    const pages = []
    
    for (let i = 0; i < lines.length; i += linesPerPage) {
      pages.push(lines.slice(i, i + linesPerPage))
    }

    return `<!DOCTYPE html><html><head><style>@page{margin:1in}body{font-family:Georgia,serif;font-size:12pt;line-height:1.6;margin:0;padding:0}.page{page-break-after:always;position:relative;min-height:9in;padding-top:40px}.page:last-child{page-break-after:auto}.header{position:absolute;top:0;left:0;right:0;padding-bottom:10px;border-bottom:2px solid #000;font-weight:bold;font-size:10pt}.page-number{position:absolute;bottom:20px;right:0;font-size:10pt;color:#666}.content{white-space:pre-wrap}.title{font-size:18pt;font-weight:bold;margin-bottom:20px;text-align:center}</style></head><body>${pages.map((pageLines, index) => `<div class="page">${jobHeader ? `<div class="header">${escapeHTML(jobHeader)}</div>` : ''}${index === 0 && jobTitle ? `<div class="title">${escapeHTML(jobTitle)}</div>` : ''}<div class="content">${escapeHTML(pageLines.join('\n'))}</div><div class="page-number">Page ${index + 1} of ${pages.length}</div></div>`).join('')}</body></html>`
  }

  const printTextContent = () => {
    if (!content.trim()) return
    
    const printWindow = window.open('', '_blank')
    if (printWindow) {
      setError(null)
      printWindow.document.write(generatePrintHTML(title, header, content))
      printWindow.document.close()
      setTimeout(() => printWindow.print(), 100)
    } else {
      setError(POPUP_BLOCKED)
    }
  }

  const showPreview = () => {
    if (!content.trim()) return
    setPreviewHTML(generatePrintHTML(title, header, content))
  }

  return (
    <div className="min-h-screen bg-[#1a1a1a] flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#242424] rounded-lg overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#2a2a2a] border-b border-[#3a3a3a]">
          <h1 className="text-lg font-semibold text-white">Print Formatter</h1>
          <p className="text-xs text-gray-400 mt-1">
            <em>Upload a file or enter text to print. Add a URL parameter <code className="text-gray-300">?file=https://...</code> to auto-print on load.</em>
          </p>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="text-xs text-red-300 bg-red-900/30 border border-red-800 rounded px-3 py-2 flex items-start justify-between gap-3">
              <span>{error}</span>
              <button onClick={() => setError(null)} className="underline shrink-0">Dismiss</button>
            </div>
          )}

          {/* File Upload */}
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1.5">Upload File</label>
            <input
              type="file"
              onChange={handleFileUpload}
              accept=".pdf,.doc,.docx,.txt,.jpg,.png"
              className="w-full text-sm text-gray-300 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-[#3a3a3a] file:text-white hover:file:bg-[#4a4a4a] cursor-pointer bg-[#2a2a2a] border border-[#3a3a3a] rounded px-2 py-1.5"
            />
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#3a3a3a]"></div>
            </div>
            <div className="relative flex justify-center">
              <span className="px-2 bg-[#242424] text-xs text-gray-500">or format text</span>
            </div>
          </div>

          {/* Text Form */}
          <div className="space-y-3">
            <div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title (optional)"
                className="w-full px-3 py-2 text-sm bg-[#2a2a2a] border border-[#3a3a3a] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#4a4a4a]"
              />
            </div>
            <div>
              <input
                type="text"
                value={header}
                onChange={(e) => setHeader(e.target.value)}
                placeholder="Header (optional)"
                className="w-full px-3 py-2 text-sm bg-[#2a2a2a] border border-[#3a3a3a] rounded text-white placeholder-gray-500 focus:outline-none focus:border-[#4a4a4a]"
              />
            </div>
            <div>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Enter content..."
                rows={8}
                className="w-full px-3 py-2 text-sm bg-[#2a2a2a] border border-[#3a3a3a] rounded text-white placeholder-gray-500 font-mono resize-none focus:outline-none focus:border-[#4a4a4a]"
              />
            </div>
            
            <div className="flex gap-2">
              <button
                onClick={printTextContent}
                disabled={!content.trim()}
                className="flex-1 bg-white text-[#242424] text-sm font-medium py-2 rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                Print
              </button>
              <button
                onClick={showPreview}
                disabled={!content.trim()}
                className="flex-1 bg-[#3a3a3a] text-white text-sm font-medium py-2 rounded hover:bg-[#4a4a4a] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                Preview
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {previewHTML && (
        <div className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
              <h3 className="text-sm font-semibold text-gray-900">Preview</h3>
              <div className="flex gap-2">
                <button
                  onClick={printTextContent}
                  className="px-3 py-1.5 text-xs font-medium bg-[#242424] text-white rounded hover:bg-[#1a1a1a]"
                >
                  Print
                </button>
                <button
                  onClick={() => setPreviewHTML(null)}
                  className="px-3 py-1.5 text-xs font-medium bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
                >
                  Close
                </button>
              </div>
            </div>
            <div 
              className="p-8 overflow-auto max-h-[calc(90vh-60px)] bg-white"
              dangerouslySetInnerHTML={{ __html: previewHTML }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
