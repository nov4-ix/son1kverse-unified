import { useEffect, useId, useRef } from 'react'
import { useAuthorizedAudio } from '../lib/useAuthorizedAudio'
import { releaseAudioFocus, requestAudioFocus, subscribeAudioFocus } from '../player/audioFocus'

export function AuthedAudio({ src, className }: { src: string | null; className?: string }) {
  const { blobUrl, error } = useAuthorizedAudio(src)
  const owner = useId()
  const audioRef = useRef<HTMLAudioElement>(null)

  useEffect(() => subscribeAudioFocus((activeOwner) => {
    const node = audioRef.current
    if (node === null) return
    if (activeOwner !== owner && !node.paused) node.pause()
  }), [owner])

  useEffect(() => () => releaseAudioFocus(owner), [owner])

  if (src === null) return null
  if (error !== null) {
    return <p className="font-mono text-[10px] text-red-400">{error}</p>
  }
  if (blobUrl === null) {
    return <p className="font-mono text-[10px] text-zinc-500">Cargando audio...</p>
  }
  return (
    <audio
      ref={audioRef}
      className={className}
      controls
      src={blobUrl}
      onPlay={() => requestAudioFocus(owner)}
      onPause={() => releaseAudioFocus(owner)}
      onEnded={() => releaseAudioFocus(owner)}
    />
  )
}
