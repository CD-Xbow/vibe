import React, { useState, useEffect, useRef } from "react";
import { useFireproof } from "use-vibes";
import { useVibe, useViewer } from "use-vibes";

export default function App() {
  const { database, useLiveQuery } = useFireproof("puter-chat-native-api")
  const { can, ready, me } = useVibe("puter-chat-native-api")
  const { viewer } = useViewer()
  const [currentMessage, setCurrentMessage] = useState("")
  const [isStreaming, setIsStreaming] = useState(false)
  const [streamingContent, setStreamingContent] = useState("")
  const [selectedModel, setSelectedModel] = useState("gpt-4.1-nano")
  const [isSignedIn, setIsSignedIn] = useState(false)
  const [userInfo, setUserInfo] = useState(null)
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [puterReady, setPuterReady] = useState(false)
  const [puterError, setPuterError] = useState("")
  const [showSettings, setShowSettings] = useState(false)
  const [isSavingSettings, setIsSavingSettings] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [showFeaturedModels, setShowFeaturedModels] = useState(true)
  const [testMode, setTestMode] = useState(false)
  const messagesEndRef = useRef(null)

  const puterModels = [
    "gpt-4o-mini", "gpt-4o", "o1", "o1-mini", "o1-pro", "o3", "o3-mini", "o4-mini",
    "gpt-4.1", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4.5-preview",
    "claude-sonnet-4", "claude-opus-4", "claude-3-7-sonnet", "claude-3-5-sonnet",
    "deepseek-chat", "deepseek-reasoner", "gemini-2.0-flash", "gemini-1.5-flash",
    "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo", "meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo",
    "meta-llama/Meta-Llama-3.1-405B-Instruct-Turbo", "mistral-large-latest",
    "pixtral-large-latest", "codestral-latest", "google/gemma-2-27b-it", "grok-beta"
  ]

  const featuredModels = [
    "gpt-4o", "gpt-4o-mini", "gpt-4.1-nano", "o1-mini", "claude-sonnet-4",
    "claude-3-5-sonnet", "deepseek-chat", "gemini-2.0-flash", "mistral-large-latest", "grok-beta"
  ]

  const makeIPLDSafe = (obj) => {
    if (obj === null || obj === undefined) return null
    if (Array.isArray(obj)) {
      return obj.filter(item => item !== null && item !== undefined).map(item => makeIPLDSafe(item))
    }
    if (typeof obj === 'object') {
      const cleaned = {}
      for (const [key, value] of Object.entries(obj)) {
        if (value !== undefined && value !== null) {
          if (typeof value === 'object') {
            const cleanedValue = makeIPLDSafe(value)
            if (cleanedValue !== null && cleanedValue !== undefined) cleaned[key] = cleanedValue
          } else {
            cleaned[key] = value
          }
        }
      }
      return Object.keys(cleaned).length > 0 ? cleaned : null
    }
    return obj
  }

  const safePut = async (doc) => {
    try {
      const safeDoc = {
        _id: doc._id || `doc-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        type: doc.type || "unknown",
        timestamp: doc.timestamp || Date.now(),
        ...makeIPLDSafe(doc)
      }
      const finalDoc = JSON.parse(JSON.stringify(safeDoc, (key, value) => value === undefined ? null : value))
      return await database.put(finalDoc)
    } catch (error) {
      console.error('Safe put error:', error)
      throw error
    }
  }

  const parseModelName = (modelId) => {
    if (!modelId || typeof modelId !== 'string') return "Unknown Model"
    let displayName = modelId.replace(/\//g, ' ').replace(/-/g, ' ').replace(/\./g, ' ')
    displayName = displayName.split(' ').map(word => {
      if (word.toLowerCase() === 'ai' || word.toLowerCase() === 'meta') return word.toUpperCase()
      if (word.length <= 2) return word.toUpperCase()
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    }).join(' ')
    return displayName
  }

  const getModelProvider = (modelId) => {
    if (!modelId || typeof modelId !== 'string') return 'Unknown'
    if (modelId.includes('/')) return modelId.split('/')[0]
    if (modelId.startsWith('gpt') || modelId.startsWith('o1') || modelId.startsWith('o3') || modelId.startsWith('o4')) return 'OpenAI'
    if (modelId.startsWith('claude')) return 'Anthropic'
    if (modelId.startsWith('gemini')) return 'Google'
    if (modelId.startsWith('mistral') || modelId.startsWith('codestral') || modelId.startsWith('pixtral')) return 'Mistral'
    if (modelId.startsWith('grok')) return 'xAI'
    if (modelId.startsWith('deepseek')) return 'DeepSeek'
    if (modelId.includes('llama') || modelId.includes('Llama')) return 'Meta'
    return 'Puter'
  }

  const availableModels = puterModels
    .filter(modelId => modelId && typeof modelId === 'string')
    .map(modelId => ({
      id: String(modelId),
      name: String(parseModelName(modelId)),
      provider: String(getModelProvider(modelId)),
      description: String(`${parseModelName(modelId)} by ${getModelProvider(modelId)}`)
    }))
    .sort((a, b) => {
      const aFeatured = featuredModels.includes(a.id)
      const bFeatured = featuredModels.includes(b.id)
      if (aFeatured && !bFeatured) return -1
      if (!aFeatured && bFeatured) return 1
      if (aFeatured && bFeatured) return featuredModels.indexOf(a.id) - featuredModels.indexOf(b.id)
      if (a.provider !== b.provider) return a.provider.localeCompare(b.provider)
      return a.name.localeCompare(b.name)
    })

  const { docs: modelSettings } = useLiveQuery("type", { key: "model-setting" }) || { docs: [] }

  const enabledModelIds = modelSettings && modelSettings.length > 0
    ? modelSettings.filter(setting => setting && setting.enabled === true && setting.modelId)
        .map(setting => setting.modelId).filter(id => id && typeof id === 'string')
    : featuredModels

  const enabledModels = availableModels.filter(model => model && model.id && enabledModelIds.includes(model.id))

  const finalEnabledModels = enabledModels.length > 0 ? enabledModels :
    availableModels.filter(model => featuredModels.includes(model.id)).slice(0, 5)

  const { docs: messages } = useLiveQuery("timestamp") || { docs: [] }
  const safeMessages = (messages || []).filter(msg => msg && msg.content && msg.role)

  const filteredModels = availableModels.filter(model => {
    if (!searchTerm || !model) return true
    try {
      const term = searchTerm.toLowerCase()
      return model.name.toLowerCase().includes(term) || model.provider.toLowerCase().includes(term) || model.id.toLowerCase().includes(term)
    } catch (error) {
      return true
    }
  })

  useEffect(() => {
    if (!selectedModel || !finalEnabledModels.find(m => m.id === selectedModel)) {
      if (finalEnabledModels.length > 0) setSelectedModel(finalEnabledModels[0].id)
    }
  }, [selectedModel, finalEnabledModels])

  useEffect(() => {
    const initPuter = async () => {
      setPuterError("")
      try {
        if (typeof window !== 'undefined' && window.puter) {
          setPuterReady(true)
          await checkAuthStatus()
          return
        }
        const script = document.createElement('script')
        script.src = 'https://js.puter.com/v2/'
        script.async = true
        script.onload = async () => {
          setTimeout(async () => {
            if (window.puter) {
              setPuterReady(true)
              await checkAuthStatus()
            } else {
              setPuterError("Puter SDK failed to initialize")
            }
          }, 500)
        }
        script.onerror = () => {
          setPuterError("Failed to load Puter SDK. Please check your internet connection.")
        }
        document.head.appendChild(script)
        return () => {
          try {
            if (script.parentNode) script.parentNode.removeChild(script)
          } catch (error) {}
        }
      } catch (error) {
        setPuterError("Error initializing Puter: " + (error.message || "Unknown error"))
      }
    }
    initPuter()
  }, [])

  const seededSettingsRef = useRef(false)
  useEffect(() => {
    const initModelSettings = async () => {
      if (seededSettingsRef.current || availableModels.length === 0) return
      if (!ready || !can.create({ type: "model-setting", modelId: "x", enabled: true }).ok) return
      seededSettingsRef.current = true

      try {
        const existing = await database.query("type", { key: "model-setting" })
        if (existing && existing.rows && existing.rows.length > 0) return
      } catch (error) {
        console.error('Could not check existing model settings:', error)
        return
      }

      try {
        for (const model of availableModels) {
          if (model && model.id) {
            await safePut({
              _id: `model-setting-${model.id.replace(/[^a-zA-Z0-9]/g, '-')}`,
              type: "model-setting",
              modelId: String(model.id),
              enabled: Boolean(featuredModels.includes(model.id)),
              timestamp: Date.now()
            })
          }
        }
      } catch (error) {
        console.error('Error initializing model settings:', error)
      }
    }
    initModelSettings()
  }, [availableModels.length, database, ready, can])

  const checkAuthStatus = async () => {
    if (!window.puter || !window.puter.auth) return
    try {
      const signedIn = await window.puter.auth.isSignedIn()
      setIsSignedIn(signedIn)
      if (signedIn) {
        try {
          const user = await window.puter.auth.getUser()
          setUserInfo({
            username: (user && user.username) ? String(user.username) : "user",
            email: (user && user.email) ? String(user.email) : "",
            email_confirmed: Boolean(user && user.email_confirmed),
            uuid: (user && (user.uuid || user.id)) ? String(user.uuid || user.id) : `user-${Date.now()}`
          })
        } catch (userError) {
          setUserInfo({ username: "user", email: "", email_confirmed: false, uuid: `user-${Date.now()}` })
        }
      } else {
        setUserInfo(null)
      }
    } catch (error) {
      setIsSignedIn(false)
      setUserInfo(null)
    }
  }

  const toggleModelEnabled = async (modelId) => {
    if (!modelId || typeof modelId !== 'string') return
    const existingSetting = modelSettings.find(setting => setting && setting.modelId === modelId)
    const candidate = existingSetting ? { ...existingSetting, enabled: !existingSetting.enabled } : { type: "model-setting", modelId, enabled: true }
    if (!can.create(candidate).ok && !can.edit(candidate).ok) return

    try {
      if (existingSetting) {
        await safePut({ ...existingSetting, enabled: Boolean(!existingSetting.enabled), timestamp: Date.now() })
      } else {
        await safePut({
          _id: `model-setting-${modelId.replace(/[^a-zA-Z0-9]/g, '-')}`,
          type: "model-setting", modelId: String(modelId), enabled: true, timestamp: Date.now()
        })
      }
      const currentEnabled = modelSettings.filter(s => s && s.enabled && s.modelId !== modelId)
      if (currentEnabled.length === 0 && existingSetting && existingSetting.enabled) return
      if (modelId === selectedModel && existingSetting && existingSetting.enabled) {
        const remainingEnabled = finalEnabledModels.filter(model => model.id !== modelId)
        if (remainingEnabled.length > 0) setSelectedModel(remainingEnabled[0].id)
      }
    } catch (error) {
      console.error('Error toggling model:', error)
    }
  }

  const saveModelSettings = async () => {
    setIsSavingSettings(true)
    try {
      await new Promise(resolve => setTimeout(resolve, 300))
      setShowSettings(false)
    } finally {
      setIsSavingSettings(false)
    }
  }

  const handleSignIn = async () => {
    if (!window.puter || !window.puter.auth) {
      alert("Puter SDK not ready. Please wait a moment and try again.")
      return
    }
    setIsSigningIn(true)
    setPuterError("")
    try {
      await window.puter.auth.signIn()
      await checkAuthStatus()
    } catch (error) {
      setPuterError("Sign in failed: " + String(error.message || "Unknown error"))
    } finally {
      setIsSigningIn(false)
    }
  }

  const handleSignOut = async () => {
    if (!window.puter || !window.puter.auth) return
    try {
      await window.puter.auth.signOut()
      setIsSignedIn(false)
      setUserInfo(null)
    } catch (error) {
      setIsSignedIn(false)
      setUserInfo(null)
    }
  }

  const scrollToBottom = () => {
    try { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }) } catch (error) {}
  }

  useEffect(() => { scrollToBottom() }, [safeMessages, streamingContent])

  const sendMessage = async () => {
    if (!currentMessage.trim() || isStreaming || !isSignedIn) return
    if (!ready) return
    const authorHandle = viewer?.userHandle
    if (!can.create({ type: "message", authorHandle }).ok) return

    const userMessage = String(currentMessage.trim())
    setCurrentMessage("")
    setIsStreaming(true)
    setStreamingContent("")

    try {
      await safePut({
        role: "user", content: String(userMessage), timestamp: Date.now(),
        userId: String((userInfo && userInfo.uuid) || "anonymous"),
        authorHandle
      })

      let fullResponse = ""
      if (window.puter && window.puter.ai && window.puter.ai.chat) {
        try {
          const conversationHistory = safeMessages
            .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
            .slice(-10)
            .map(msg => ({ role: String(msg.role || "user"), content: String(msg.content || "") }))
          conversationHistory.push({ role: "user", content: String(userMessage) })

          const generator = await window.puter.ai.chat(conversationHistory, {
            model: String(selectedModel), stream: true, temperature: 0.7, max_tokens: 2000
          })

          for await (const chunk of generator) {
            if (chunk && typeof chunk === 'string') {
              fullResponse += chunk
              setStreamingContent(String(fullResponse))
            } else if (chunk && chunk.text && typeof chunk.text === 'string') {
              fullResponse += chunk.text
              setStreamingContent(String(fullResponse))
            } else if (chunk && chunk.content && typeof chunk.content === 'string') {
              fullResponse += chunk.content
              setStreamingContent(String(fullResponse))
            }
          }
        } catch (aiError) {
          let errorMessage = "I encountered an error processing your request. "
          if (aiError.message) {
            if (aiError.message.includes('authentication')) errorMessage += "Please try signing out and signing back in."
            else if (aiError.message.includes('model')) errorMessage += `The model "${selectedModel}" may be temporarily unavailable. Try switching to a different model.`
            else if (aiError.message.includes('quota') || aiError.message.includes('limit')) errorMessage += "You may have reached your usage limit. Please try again later."
            else errorMessage += "Please try again or switch to a different model."
          }
          fullResponse = errorMessage
          setStreamingContent(fullResponse)
        }
      } else {
        fullResponse = "Puter AI service is not available. Please refresh the page and try again."
        setStreamingContent(fullResponse)
      }

      await safePut({
        role: "assistant", content: String(fullResponse), timestamp: Date.now(),
        model: String(selectedModel), userId: String((userInfo && userInfo.uuid) || "anonymous"),
        testMode: Boolean(testMode), authorHandle
      })
    } catch (error) {
      const errorMessage = "Sorry, I encountered an error. Please try again or check your connection."
      try {
        await safePut({
          role: "assistant", content: String(errorMessage), timestamp: Date.now(),
          model: String(selectedModel), isError: true,
          userId: String((userInfo && userInfo.uuid) || "anonymous"), authorHandle
        })
      } catch (dbError) {}
    } finally {
      setIsStreaming(false)
      setStreamingContent("")
    }
  }

  const clearChat = async () => {
    if (!confirm("Clear all chat history?")) return
    try {
      for (const msg of safeMessages) {
        if (msg && msg._id && can.delete(msg).ok) await database.del(msg._id)
      }
    } catch (error) {
      setPuterError("Could not clear the chat history. Please try again.")
    }
  }

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const getModelDisplayName = (modelId) => {
    if (!modelId) return "Unknown Model"
    const model = availableModels.find(m => m && m.id === modelId)
    return model ? model.name : parseModelName(modelId)
  }

  const isModelEnabled = (modelId) => {
    if (!modelId) return false
    const setting = modelSettings.find(setting => setting && setting.modelId === modelId)
    return setting ? Boolean(setting.enabled) : featuredModels.includes(modelId)
  }

  const groupedModels = filteredModels.reduce((groups, model) => {
    if (model && model.provider) {
      if (!groups[model.provider]) groups[model.provider] = []
      groups[model.provider].push(model)
    }
    return groups
  }, {})

  const canManageModels = ready && can.create({ type: "model-setting", modelId: "x", enabled: true }).ok

  const enableFeaturedModels = async () => {
    if (!canManageModels) return
    try {
      for (const modelId of featuredModels) {
        if (modelId && typeof modelId === 'string') {
          const existingSetting = modelSettings.find(setting => setting && setting.modelId === modelId)
          if (existingSetting && !existingSetting.enabled) {
            await safePut({ ...existingSetting, enabled: true, timestamp: Date.now() })
          } else if (!existingSetting) {
            await safePut({
              _id: `model-setting-${modelId.replace(/[^a-zA-Z0-9]/g, '-')}`,
              type: "model-setting", modelId: String(modelId), enabled: true, timestamp: Date.now()
            })
          }
        }
      }
    } catch (error) {}
  }

  const toggleAllModels = async (enable) => {
    if (!canManageModels) return
    try {
      for (const model of filteredModels) {
        if (model && model.id) {
          const existingSetting = modelSettings.find(setting => setting && setting.modelId === model.id)
          if (existingSetting) {
            await safePut({ ...existingSetting, enabled: Boolean(enable), timestamp: Date.now() })
          } else {
            await safePut({
              _id: `model-setting-${model.id.replace(/[^a-zA-Z0-9]/g, '-')}`,
              type: "model-setting", modelId: String(model.id), enabled: Boolean(enable), timestamp: Date.now()
            })
          }
        }
      }
    } catch (error) {}
  }

  const c = {
    page: "flex flex-col h-screen bg-[var(--background)] text-[var(--text-primary)]",
  }

  return (
    <div className={c.page}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-[var(--surface)] border-b border-[var(--border)]">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-[var(--primary)] rounded-lg flex items-center justify-center">
            <span className="text-lg font-bold text-[var(--on-primary,#fff)]">AI</span>
          </div>
          <div>
            <h1 className="font-bold text-xl text-[var(--text-primary)]">Puter AI Chat</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {puterModels.length} Native Puter Models • {enabledModelIds.length} Enabled
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <label className="flex items-center space-x-2 text-sm">
            <input
              type="checkbox"
              checked={testMode}
              onChange={(e) => setTestMode(e.target.checked)}
              className="w-4 h-4"
            />
            <span className="text-[var(--text-secondary)]">Test Mode</span>
          </label>

          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            disabled={isStreaming || !isSignedIn}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-50 max-w-[200px] h-10"
          >
            {finalEnabledModels.map((model) => (
              <option key={model.id} value={model.id} title={model.description}>{model.name}</option>
            ))}
          </select>

          {canManageModels && (
            <button
              onClick={() => setShowSettings(true)}
              disabled={!puterReady}
              className="px-4 py-2 text-sm bg-[var(--secondary)] text-[var(--text-primary)] font-semibold rounded-lg shadow-sm"
            >
              Models
            </button>
          )}

          <button
            onClick={clearChat}
            disabled={!isSignedIn || safeMessages.length === 0}
            className="px-4 py-2 text-sm bg-[var(--primary)] disabled:opacity-50 text-[var(--on-primary,#fff)] font-semibold rounded-lg shadow-sm"
          >
            Clear
          </button>

          {!puterReady ? (
            <div className="px-4 py-2 text-sm bg-[var(--warning)] text-[var(--text-primary)] rounded-lg">
              {puterError ? "Error" : "Loading..."}
            </div>
          ) : isSignedIn ? (
            <div className="flex items-center space-x-3">
              <div className="text-right">
                <div className="text-sm font-semibold text-[var(--accent)]">{(userInfo && userInfo.username) || 'User'}</div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {(userInfo && userInfo.email_confirmed) ? 'Verified' : 'Signed In'}
                </div>
              </div>
              <button onClick={handleSignOut} className="px-3 py-2 text-sm bg-[var(--secondary)] text-[var(--text-primary)] rounded-lg shadow-sm">
                Sign Out
              </button>
            </div>
          ) : (
            <button
              onClick={handleSignIn}
              disabled={isSigningIn || !puterReady}
              className="px-4 py-2 text-sm bg-[var(--primary)] disabled:opacity-50 text-[var(--on-primary,#fff)] font-semibold rounded-lg shadow-sm"
            >
              {isSigningIn ? "Signing In..." : "Sign In"}
            </button>
          )}
        </div>
      </div>

      {puterError && (
        <div className="p-4 bg-[var(--error)]/20 border-b border-[var(--error)]/40 text-[var(--error)] text-sm">
          <strong>Puter Error:</strong> {puterError}
          <button onClick={() => window.location.reload()} className="ml-4 px-3 py-1 bg-[var(--primary)] text-[var(--on-primary,#fff)] rounded text-xs">
            Reload
          </button>
        </div>
      )}

      {showSettings && canManageModels && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--surface-overlay)] border-[3px] border-[var(--border)] rounded w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden shadow-lg">
            <div className="flex items-center justify-between p-6 border-b border-[var(--border)] flex-shrink-0">
              <div>
                <h2 className="text-xl font-bold text-[var(--text-primary)]">Native Puter AI Models</h2>
                <p className="text-sm text-[var(--text-secondary)] mt-1">
                  {puterModels.length} total models • {enabledModelIds.length} enabled
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <button onClick={saveModelSettings} disabled={isSavingSettings} className="px-4 py-2 text-sm bg-[var(--success)] disabled:opacity-50 text-[var(--text-primary)] font-semibold rounded-lg shadow-sm">
                  {isSavingSettings ? "Saving..." : "Save & Close"}
                </button>
                <button onClick={() => setShowSettings(false)} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xl p-2">
                  ×
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-[var(--border)] flex-shrink-0">
              <div className="flex flex-wrap items-center gap-3 mb-3">
                <input
                  type="text"
                  placeholder="Search models by name, provider, or ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="flex-1 min-w-[300px] bg-[var(--surface)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)]"
                />
                <button onClick={enableFeaturedModels} className="px-3 py-2 text-sm bg-[var(--primary)] text-[var(--on-primary,#fff)] font-semibold rounded-lg shadow-sm whitespace-nowrap">
                  Enable Featured
                </button>
                <button onClick={() => toggleAllModels(true)} className="px-3 py-2 text-sm bg-[var(--success)] text-[var(--text-primary)] font-semibold rounded-lg shadow-sm whitespace-nowrap">
                  Enable All
                </button>
                <button onClick={() => toggleAllModels(false)} className="px-3 py-2 text-sm bg-[var(--secondary)] text-[var(--text-primary)] font-semibold rounded-lg shadow-sm whitespace-nowrap">
                  Disable All
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="p-4">
                {!searchTerm && (
                  <div className="mb-6">
                    <button
                      onClick={() => setShowFeaturedModels(!showFeaturedModels)}
                      className="flex items-center space-x-2 text-lg font-semibold text-[var(--text-primary)] mb-3"
                    >
                      <span className={`transform transition-transform ${showFeaturedModels ? 'rotate-90' : ''}`}>▶</span>
                      <span>Featured Puter Models ({featuredModels.length})</span>
                    </button>

                    {showFeaturedModels && (
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 p-4 bg-[var(--surface)] rounded-lg border border-[var(--border)]">
                        {featuredModels.filter(modelId => availableModels.find(m => m && m.id === modelId)).map(modelId => {
                          const model = availableModels.find(m => m && m.id === modelId)
                          if (!model) return null
                          return (
                            <div
                              key={modelId}
                              className={`p-3 rounded-lg border cursor-pointer transition-all ${
                                isModelEnabled(modelId)
                                  ? 'bg-[var(--success)]/20 border-[var(--success)] text-[var(--text-primary)] shadow-sm'
                                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-secondary)]'
                              }`}
                              onClick={() => toggleModelEnabled(modelId)}
                            >
                              <div className="font-semibold text-sm truncate" title={model.name}>{model.name}</div>
                              <div className="text-xs mt-1 opacity-75 truncate" title={model.provider}>{model.provider}</div>
                              <div className="text-xs mt-2 text-center">{isModelEnabled(modelId) ? 'Enabled' : 'Disabled'}</div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-4">
                    {searchTerm ? `Search Results (${filteredModels.length})` : `All Puter Models by Provider`}
                  </h3>

                  {Object.keys(groupedModels).length > 0 ? (
                    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
                      {Object.entries(groupedModels).sort(([a], [b]) => a.localeCompare(b)).map(([provider, models]) => (
                        <div key={provider} className="border-b border-[var(--border)] last:border-b-0">
                          <div className="p-4 bg-[var(--secondary)]/30 font-semibold text-[var(--text-primary)] flex items-center justify-between">
                            <span>{provider} ({models.length} models)</span>
                            <div className="flex space-x-2">
                              <button
                                onClick={() => models.forEach(model => { if (!isModelEnabled(model.id)) toggleModelEnabled(model.id) })}
                                className="px-2 py-1 text-xs bg-[var(--success)] text-[var(--text-primary)] rounded font-semibold"
                              >
                                Enable All
                              </button>
                              <button
                                onClick={() => models.forEach(model => { if (isModelEnabled(model.id)) toggleModelEnabled(model.id) })}
                                className="px-2 py-1 text-xs bg-[var(--secondary)] text-[var(--text-primary)] rounded font-semibold"
                              >
                                Disable All
                              </button>
                            </div>
                          </div>

                          <div className="divide-y divide-[var(--border)]">
                            {models.map((model) => {
                              if (!model || !model.id) return null
                              return (
                                <div key={model.id} className="p-3">
                                  <div className="flex items-start space-x-3">
                                    <input
                                      type="checkbox"
                                      id={`model-${model.id}`}
                                      checked={isModelEnabled(model.id)}
                                      onChange={() => toggleModelEnabled(model.id)}
                                      className="mt-1 w-4 h-4"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <label htmlFor={`model-${model.id}`} className="cursor-pointer">
                                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                                          <div className="font-semibold text-[var(--text-primary)]">{model.name}</div>
                                          {featuredModels.includes(model.id) && (
                                            <span className="px-2 py-1 text-xs bg-[var(--primary)]/20 text-[var(--primary)] rounded border border-[var(--primary)]/40">
                                              Featured
                                            </span>
                                          )}
                                          <span className="px-2 py-1 text-xs bg-[var(--accent)]/20 text-[var(--accent)] rounded border border-[var(--accent)]/40">
                                            Native Puter
                                          </span>
                                        </div>
                                        <div className="text-xs text-[var(--text-secondary)] mb-1 font-mono break-all">{model.id}</div>
                                        <div className="text-sm text-[var(--text-secondary)]">{model.description}</div>
                                      </label>
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-[var(--text-secondary)]">
                      No models found matching your search criteria.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--border)] bg-[var(--surface)] flex-shrink-0">
              <div className="flex items-center justify-between text-sm text-[var(--text-secondary)]">
                <span>
                  Native Puter Models: {puterModels.length} • Enabled: {enabledModelIds.length} • Test Mode: {testMode ? 'ON' : 'OFF'}
                </span>
                <span>Powered by Official Puter AI API</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {!isSignedIn && puterReady && !puterError && (
          <div className="text-center bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
            <div className="flex items-center justify-center mb-4">
              <span className="text-xl font-bold text-[var(--text-primary)]">Sign In Required</span>
            </div>
            <p className="text-[var(--text-secondary)] mb-4">
              Sign in with your Puter account to access native AI chat features.
              Experience {puterModels.length} official Puter AI models including GPT-4o, Claude Sonnet 4, and DeepSeek.
            </p>
          </div>
        )}

        {safeMessages.length === 0 && !streamingContent && isSignedIn && (
          <div className="text-center mt-8">
            <h2 className="text-2xl font-bold mb-3 text-[var(--text-primary)]">Welcome to Native Puter AI Chat</h2>
            <p className="text-[var(--text-secondary)] mb-6 max-w-2xl mx-auto italic">
              Experience AI conversation with {puterModels.length} official Puter AI models.
              Native API integration provides seamless streaming, enhanced error handling, and direct access to the latest AI models.
              All conversations are stored securely using Fireproof's database.
            </p>
            <div className="mt-6 p-4 bg-[var(--surface)] rounded-lg max-w-md mx-auto border border-[var(--border)]">
              <p className="text-sm text-[var(--accent)] mb-2">Currently using: {getModelDisplayName(selectedModel)}</p>
              <p className="text-sm text-[var(--accent)]">Provider: {getModelProvider(selectedModel)}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-2">
                Signed in as {(userInfo && userInfo.username) || 'User'} • Test Mode: {testMode ? 'ON' : 'OFF'} • {enabledModelIds.length} models enabled
              </p>
            </div>
          </div>
        )}

        {safeMessages
          .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
          .map((message) => (
          <div key={message._id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-xs sm:max-w-md lg:max-w-lg rounded-xl px-4 py-3 border ${
              message.role === "user"
                ? "bg-[var(--primary)] text-[var(--on-primary,#fff)] border-[var(--border)]"
                : message.isError
                  ? "bg-[var(--error)]/20 border-[var(--error)]/40 text-[var(--error)]"
                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-primary)]"
            }`}>
              <div className="whitespace-pre-wrap break-words leading-relaxed">{message.content}</div>
              <div className="text-xs mt-2 flex items-center justify-between opacity-80">
                <span>{new Date(message.timestamp || 0).toLocaleTimeString()}</span>
                <div className="flex items-center space-x-2">
                  {message.testMode && (
                    <span className="text-xs bg-[var(--warning)]/20 text-[var(--warning)] px-2 py-1 rounded border border-[var(--warning)]/40">TEST</span>
                  )}
                  {message.model && (
                    <span className="font-medium" title={message.model}>{getModelDisplayName(message.model)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}

        {isStreaming && streamingContent && (
          <div className="flex justify-start">
            <div className="max-w-xs sm:max-w-md lg:max-w-lg rounded-xl px-4 py-3 bg-[var(--surface)] border border-[var(--accent)] text-[var(--text-primary)]">
              <div className="whitespace-pre-wrap break-words leading-relaxed">{streamingContent}</div>
              <div className="text-xs text-[var(--accent)] mt-2 flex items-center justify-between">
                <div className="flex items-center">
                  <div className="flex space-x-1 mr-2">
                    <div className="w-2 h-2 bg-[var(--accent)] rounded-full animate-pulse"></div>
                    <div className="w-2 h-2 bg-[var(--accent)] rounded-full animate-pulse" style={{animationDelay: '0.2s'}}></div>
                    <div className="w-2 h-2 bg-[var(--accent)] rounded-full animate-pulse" style={{animationDelay: '0.4s'}}></div>
                  </div>
                  Puter AI is responding...
                </div>
                <div className="flex items-center space-x-2">
                  {testMode && (
                    <span className="text-xs bg-[var(--warning)]/20 text-[var(--warning)] px-2 py-1 rounded border border-[var(--warning)]/40">TEST</span>
                  )}
                  <span className="font-medium" title={selectedModel}>{getModelDisplayName(selectedModel)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-6 bg-[var(--surface)] border-t border-[var(--border)]">
        <div className="flex space-x-4">
          <textarea
            value={currentMessage}
            onChange={(e) => setCurrentMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={isSignedIn ? `Message ${getModelDisplayName(selectedModel)}${testMode ? ' (Test Mode)' : ''}...` : puterReady ? "Sign in to start chatting..." : "Loading..."}
            disabled={isStreaming || !isSignedIn || !puterReady}
            className="flex-1 bg-[var(--background)] border border-[var(--border)] rounded-xl px-4 py-3 text-[var(--text-primary)] resize-none disabled:opacity-50 min-h-[52px] max-h-32"
            rows={1}
          />
          <button
            onClick={sendMessage}
            disabled={!currentMessage.trim() || isStreaming || !isSignedIn || !puterReady}
            className="px-6 py-3 bg-[var(--primary)] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl flex items-center justify-center min-w-[60px] shadow-sm"
          >
            {isStreaming ? (
              <div className="w-5 h-5 border-2 border-[var(--on-primary,#fff)] border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <span className="text-lg text-[var(--on-primary,#fff)]">Send</span>
            )}
          </button>
        </div>
        <div className="text-xs text-[var(--text-secondary)] mt-3 text-center">
          {isSignedIn
            ? `Press Enter to send • Shift+Enter for new line • Native Puter AI API${testMode ? ' • Test Mode Enabled' : ''}`
            : puterReady ? "Sign in with Puter to access AI features"
            : "Loading Puter SDK..."
          }
        </div>
      </div>

      {/* Footer */}
      <div className="text-xs text-[var(--text-secondary)] text-center p-3 border-t border-[var(--border)]">
        <span>
          Built with Native Puter AI API • SDK: {puterReady ? "Ready" : "Loading"} • Auth: {isSignedIn ? "Signed In" : "Not Signed In"} • Models: {puterModels.length} Official • Test Mode: {testMode ? 'ON' : 'OFF'}
        </span>
      </div>
    </div>
  )
}