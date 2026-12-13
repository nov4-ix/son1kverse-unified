import { ModeTransition } from './components/ModeTransition'
import { PixelNerve } from './components/PixelNerve'
import { AuthProvider } from './context/AuthContext'
import { StudioProvider } from './context/StudioContext'
import { SystemModeProvider, useSystemMode } from './context/SystemModeContext'
import { GlobalPlayer } from './player/GlobalPlayer'
import { GlobalPlayerProvider } from './player/GlobalPlayerProvider'
import { AlvaeConsole } from './views/AlvaeConsole'
import { XentrixLanding } from './views/XentrixLanding'

function Shell() {
  const { mode } = useSystemMode()
  return (
    <>
      <PixelNerve />
      <ModeTransition />
      {mode === 'xentrix' ? <XentrixLanding /> : <AlvaeConsole />}
    </>
  )
}

export function App() {
  return (
    <SystemModeProvider>
      <AuthProvider>
        <StudioProvider>
          <GlobalPlayerProvider>
            <Shell />
            <GlobalPlayer />
          </GlobalPlayerProvider>
        </StudioProvider>
      </AuthProvider>
    </SystemModeProvider>
  )
}
