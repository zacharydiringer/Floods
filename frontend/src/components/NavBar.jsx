export function NavBar({ view, setView }) {
  const tabs = [
    { id: 'home',  label: '🌊', title: 'Play'  },
    { id: 'rules', label: '📖', title: 'Rules' },
  ]
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50">
      <div className="max-w-md mx-auto flex">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setView(t.id)}
            className={`flex-1 flex flex-col items-center py-3 gap-0.5 transition-colors
              ${view === t.id ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <span className="text-xl">{t.label}</span>
            <span className="text-xs font-medium">{t.title}</span>
          </button>
        ))}
      </div>
    </nav>
  )
}