"use client"

import { useId, useState } from "react"
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, RotateCcwIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { LinkFields, linkError, PointLink } from "@/features/library/components/link-fields"
import { linkLabel } from "@/features/library/lib/links"

import { customBlock, libraryLinkFor, libraryTextFor, moveById, removeById, replaceById } from "../lib/build"
import { MAX_TEXT, type ResumeBlock } from "../lib/snapshot"

import { focusAfterMove, useBuilder } from "./builder-context"

/**
 * The blocks of one entry or list section. Each block shows its text, an
 * edit action, reorder controls and "Remove from resume", which never
 * touches the Master Library (style guide 8.2).
 */
export function BlockList({
  blocks,
  onChange,
  noun,
  links = false,
  addLabel,
  placeholder,
}: {
  blocks: ResumeBlock[]
  onChange: (fn: (blocks: ResumeBlock[]) => ResumeBlock[]) => void
  /** "point", "skill", "paragraph" — used in button labels. */
  noun: string
  /** Points can end with a link ("Case study"); skills and summaries can't. */
  links?: boolean
  addLabel: string
  placeholder?: string
}) {
  const { announce } = useBuilder()
  const addId = useId()
  return (
    <div className="flex flex-col gap-2">
      {blocks.length > 0 && (
        <ol className="flex flex-col gap-2">
          {blocks.map((block, index) => (
            <BlockRow
              key={block.id}
              block={block}
              index={index}
              total={blocks.length}
              noun={noun}
              links={links}
              onMove={(direction) => {
                onChange((list) => moveById(list, block.id, direction))
                announce(`Moved to position ${index + 1 + direction} of ${blocks.length}.`)
                focusAfterMove(`block-${block.id}`, direction)
              }}
              onRemove={() => {
                const neighbour = blocks[index + 1] ?? blocks[index - 1]
                onChange((list) => removeById(list, block.id))
                announce(`Removed ${noun} ${index + 1} from this resume.`)
                requestAnimationFrame(() =>
                  document.getElementById(neighbour ? `block-${neighbour.id}-edit` : `${addId}-open`)?.focus(),
                )
              }}
              onSave={(next, reset) =>
                onChange((list) =>
                  replaceById(list, block.id, (b) => {
                    const changed = next.text !== b.text || (next.link ?? "") !== (b.link ?? "") || (next.linkLabel ?? "") !== (b.linkLabel ?? "")
                    return { ...b, ...next, edited: reset ? false : b.edited || changed }
                  }),
                )
              }
            />
          ))}
        </ol>
      )}
      <AddLine
        id={addId}
        label={addLabel}
        placeholder={placeholder}
        onAdd={(text) => {
          onChange((list) => [...list, customBlock(text)])
          announce(`Added ${noun}.`)
        }}
      />
    </div>
  )
}

function BlockRow({
  block,
  index,
  total,
  noun,
  links,
  onMove,
  onRemove,
  onSave,
}: {
  block: ResumeBlock
  index: number
  total: number
  noun: string
  links: boolean
  onMove: (direction: -1 | 1) => void
  onRemove: () => void
  onSave: (next: Pick<ResumeBlock, "text" | "link" | "linkLabel">, reset?: boolean) => void
}) {
  const { library } = useBuilder()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(block.text)
  const [link, setLink] = useState(block.link ?? "")
  const [label, setLabel] = useState(block.linkLabel ?? "")
  const [tried, setTried] = useState(false)
  const position = `${noun} ${index + 1}`
  const prefix = `block-${block.id}`
  const libraryText = libraryTextFor(block, { items: library.items, entries: library.entriesById, skills: library.skillsById })
  const libraryLink = libraryLinkFor(block, library.items)
  const canReset = block.source !== null && block.edited && libraryText !== undefined

  function finish(save: boolean) {
    if (save) {
      setTried(true)
      if (!text.trim() || linkError(link)) return
      onSave(links ? { text: text.trim(), link: link.trim(), linkLabel: link.trim() ? label.trim() : "" } : { text: text.trim() })
    }
    setEditing(false)
    requestAnimationFrame(() => document.getElementById(`${prefix}-edit`)?.focus())
  }

  return (
    <li className="flex flex-col gap-2 border-2 border-pow-black bg-pow-white p-3 sm:flex-row sm:items-start">
      {editing ? (
        <form
          className="flex flex-1 flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            finish(true)
          }}
        >
          <Label htmlFor={`${prefix}-text`} className="sr-only">
            Edit {position} for this resume
          </Label>
          <Textarea
            id={`${prefix}-text`}
            autoFocus
            rows={3}
            maxLength={MAX_TEXT}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") finish(false)
            }}
          />
          {links && <LinkFields id={prefix} link={link} label={label} onLink={setLink} onLabel={setLabel} showError={tried} />}
          <p className="text-xs font-semibold text-pow-muted">Changes here apply to this resume only.</p>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!text.trim()}>
              Save
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => finish(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-1 flex-col gap-1.5">
          <p className="text-sm font-medium whitespace-pre-line">
            {block.text}
            {links && block.link?.trim() && (
              <>
                {" "}
                <PointLink link={block.link} label={linkLabel(block.linkLabel)} />
              </>
            )}
          </p>
          {(block.source === null || block.edited) && (
            <div className="flex flex-wrap gap-1.5">
              {block.source === null ? (
                <Badge variant="outline">Custom</Badge>
              ) : (
                <Badge variant="outline">Edited for this resume</Badge>
              )}
            </div>
          )}
        </div>
      )}

      {!editing && (
        <div className="flex shrink-0 flex-wrap gap-1 self-end sm:self-start">
          <Button id={`${prefix}-up`} variant="ghost" size="icon-sm" disabled={index === 0} aria-label={`Move ${position} up`} onClick={() => onMove(-1)}>
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            id={`${prefix}-down`}
            variant="ghost"
            size="icon-sm"
            disabled={index === total - 1}
            aria-label={`Move ${position} down`}
            onClick={() => onMove(1)}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
          <Button
            id={`${prefix}-edit`}
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${position}`}
            onClick={() => {
              setText(block.text)
              setLink(block.link ?? "")
              setLabel(block.linkLabel ?? "")
              setTried(false)
              setEditing(true)
            }}
          >
            <PencilIcon aria-hidden />
          </Button>
          {canReset && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Use the library wording for ${position}`}
              title="Use the library wording"
              onClick={() => onSave({ text: libraryText!, ...(libraryLink ?? {}) }, true)}
            >
              <RotateCcwIcon aria-hidden />
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${position} from this resume`} title="Remove from this resume" onClick={onRemove}>
            <XIcon aria-hidden />
          </Button>
        </div>
      )}
    </li>
  )
}

function AddLine({
  id,
  label,
  placeholder,
  onAdd,
}: {
  id: string
  label: string
  placeholder?: string
  onAdd: (text: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => document.getElementById(`${id}-open`)?.focus())
  }

  if (!open)
    return (
      <Button id={`${id}-open`} type="button" variant="ghost" size="sm" className="self-start" onClick={() => setOpen(true)}>
        + {label}
      </Button>
    )

  return (
    <form
      className="flex flex-col gap-2 border-2 border-dashed border-pow-black p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        onAdd(text.trim())
        setText("")
        document.getElementById(id)?.focus()
      }}
    >
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        autoFocus
        rows={2}
        maxLength={MAX_TEXT}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") close()
        }}
      />
      <p className="text-xs font-semibold text-pow-muted">Added to this resume only, not to your library.</p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!text.trim()}>
          Add
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={close}>
          Done
        </Button>
      </div>
    </form>
  )
}
