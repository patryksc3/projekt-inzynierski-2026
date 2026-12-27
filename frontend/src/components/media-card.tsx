import { ArrowUpRight, FileImage, Film } from 'lucide-react'
import type { LibraryMedia } from '@/lib/media-api'

export function MediaCard({
  item,
  onSelect,
}: {
  item: LibraryMedia
  onSelect: (item: LibraryMedia) => void
}) {
  const FileIcon = item.kind === 'video' ? Film : FileImage
  return (
    <button
      className="media-card"
      onClick={() => onSelect(item)}
      aria-label={`Szczegóły: ${item.name}`}
    >
      <div className="media-thumbnail">
        <div className="media-artwork" aria-hidden="true">
          <FileIcon size={17} />
        </div>
      </div>
      <div className="media-card-content">
        <strong>{item.name}</strong>
        <span>
          {item.kind === 'video' ? 'Film' : 'Zdjęcie'} · {item.format}
        </span>
      </div>
      <span className="media-card-size">{item.size}</span>
      <span className="media-card-date">{item.addedAt}</span>
      <ArrowUpRight size={16} className="media-row-arrow" aria-hidden="true" />
    </button>
  )
}
