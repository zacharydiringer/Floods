import { useState, useEffect } from 'react'
import { Home } from './pages/Home'
import { Rules } from './pages/Rules'
import { NavBar } from './components/NavBar'
import GridTest from './GridTest'

export default function Floods() {
  const [view, setView] = useState('home')
  const [showSplash, setShowSplash] = useState(true)
  const [splashView, setSplashView] = useState('intro') // 'intro' | 'rules'

  useEffect(() => {
    // On session start, always show the splash; if you prefer to remember, check localStorage
    // const seen = localStorage.getItem('floods:splashSeen')
    // setShowSplash(!seen)
  }, [])

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 pb-20">
      <header className="bg-white border-b border-gray-200 px-6 py-5 shadow-sm">
        <h1 className="text-center font-bold text-2xl text-gray-900 tracking-tight">
          🌊 Floods
        </h1>
        <p className="text-center text-gray-500 text-sm mt-1">Master the flow</p>
      </header>

      {showSplash ? (
        <div className="max-w-4xl mx-auto px-6 flex flex-col items-center justify-center min-h-[calc(100vh-120px)]">
          <div className="bg-white rounded-lg shadow-lg w-full">
            {/* Splash tabs */}
            <div className="flex border-b border-gray-200">
              <button
                onClick={() => setSplashView('intro')}
                className={`flex-1 py-4 px-6 text-center font-semibold transition-colors border-b-2
                  ${splashView === 'intro' 
                    ? 'text-blue-600 border-blue-600' 
                    : 'text-gray-600 border-transparent hover:text-gray-900'}`}
              >
                Welcome
              </button>
              <button
                onClick={() => setSplashView('rules')}
                className={`flex-1 py-4 px-6 text-center font-semibold transition-colors border-b-2
                  ${splashView === 'rules' 
                    ? 'text-blue-600 border-blue-600' 
                    : 'text-gray-600 border-transparent hover:text-gray-900'}`}
              >
                📖 Learn How to Play
              </button>
            </div>

            {/* Content */}
            <div className="p-12">
              {splashView === 'intro' ? (
                <>
                  <GridTest />
                  <button
                    className="w-full mt-8 px-8 py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition-all duration-200"
                    onClick={() => {
                      setShowSplash(false)
                      localStorage.setItem('floods:splashSeen', '1')
                    }}
                  >
                    Start Playing
                  </button>
                </>
              ) : (
                <div className="max-h-96 overflow-y-auto">
                  <Rules compact />
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <main className="max-w-4xl mx-auto px-6 py-8">
            {view === 'home'  && <Home />}
            {view === 'rules' && <Rules />}
          </main>
          <NavBar view={view} setView={setView} />
        </>
      )}
    </div>
  )
}