"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

import { useAddItem, useDeleteItem, useMoveItem, useUpdateItem } from "../api/library"
import { ITEM_KIND_LABEL } from "../lib/categories"
import { moveItem } from "../lib/items"
import { linkFields, linkLabel } from "../lib/links"
import { sortItems } from "../lib/search"
import type { LibraryEntry, LibraryItem, LibraryItemKind } from "../lib/types"

import { LinkFields, linkError, PointLink } from "./link-fields"

const MAX_ITEM = 2_000

/**
 * Responsibilities, achievements, coursework or key points for one entry
 * (PRD 4.2 A: each is selectable on its own in the resume builder).
 * Reordering uses buttons, so it works by keyboard and on phones.
 */
export function ItemsEditor({ entry, kind }: { entry: LibraryEntry; kind: LibraryItemKind }) {
  const label = ITEM_KIND_LABEL[kind]
  const items = sortItems(entry.library_items.filter((i) => i.kind === kind))
  const headingId = `items-${kind}`
  const [announcement, setAnnouncement] = useState("")
  const focusTarget = useRef<{ id: string; direction: -1 | 1; index: number } | null>(null)
  const move = useMoveItem()

  // After a move, put focus back on the button that was pressed, or on its
  // twin if the item reached the end of the list. Wait until the list has
  // re-rendered with the item in its new place.
  useEffect(() => {
    const target = focusTarget.current
    if (!target || items.findIndex((i) => i.id === target.id) !== target.index) return
    focusTarget.current = null
    const reachedEdge = target.direction === -1 ? target.index === 0 : target.index === items.length - 1
    const pressed = target.direction === -1 ? "up" : "down"
    const twin = target.direction === -1 ? "down" : "up"
    document.getElementById(`item-${target.id}-${reachedEdge ? twin : pressed}`)?.focus()
  })

  function handleMove(item: LibraryItem, direction: -1 | 1) {
    const changes = moveItem(items, item.id, direction)
    if (changes.length === 0) return
    const index = items.findIndex((i) => i.id === item.id) + direction
    focusTarget.current = { id: item.id, direction, index }
    move.mutate(changes, { onError: () => toast.error("Couldn't move it. Try again.") })
    setAnnouncement(`Moved to position ${index + 1} of ${items.length}.`)
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3 border-b-2 border-pow-black pb-2">
        <h2 id={headingId} className="text-xl font-extrabold">
          {label.heading}
        </h2>
        <span className="text-sm font-bold text-pow-dark-grey">{items.length}</span>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {items.length > 0 ? (
        <ol className="flex flex-col gap-3">
          {items.map((item, index) => (
            <ItemRow
              key={item.id}
              item={item}
              index={index}
              total={items.length}
              noun={label.one}
              onMove={(d) => handleMove(item, d)}
            />
          ))}
        </ol>
      ) : (
        <p className="text-sm font-medium text-pow-muted">No {label.plural} yet.</p>
      )}

      <AddItem entry={entry} kind={kind} siblings={items} />
    </section>
  )
}

function ItemRow({
  item,
  index,
  total,
  noun,
  onMove,
}: {
  item: LibraryItem
  index: number
  total: number
  noun: string
  onMove: (direction: -1 | 1) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(item.text)
  const [link, setLink] = useState(item.link ?? "")
  const [label, setLabel] = useState(item.link_label ?? "")
  const [tried, setTried] = useState(false)
  const update = useUpdateItem()
  const remove = useDeleteItem()
  const position = `${noun} ${index + 1}`
  const editId = `item-${item.id}-edit`

  function startEditing() {
    setDraft(item.text)
    setLink(item.link ?? "")
    setLabel(item.link_label ?? "")
    setTried(false)
    setEditing(true)
  }

  async function saveEdit() {
    const text = draft.trim()
    setTried(true)
    if (!text || linkError(link)) return
    const fields = linkFields(link, label)
    try {
      if (text !== item.text || fields.link !== item.link || fields.link_label !== item.link_label)
        await update.mutateAsync({ id: item.id, text, ...fields })
      setEditing(false)
      requestAnimationFrame(() => document.getElementById(`item-${item.id}-editbtn`)?.focus())
    } catch {
      toast.error("Couldn't save the change. Try again.")
    }
  }

  return (
    <li className="flex flex-col gap-3 border-2 border-pow-black bg-pow-white p-4 sm:flex-row sm:items-start">
      <span aria-hidden className="w-6 shrink-0 text-sm font-extrabold text-pow-dark-grey">
        {index + 1}.
      </span>
      {editing ? (
        <form
          className="flex flex-1 flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            saveEdit()
          }}
        >
          <Label htmlFor={editId} className="sr-only">
            Edit {position}
          </Label>
          <Textarea
            id={editId}
            autoFocus
            rows={3}
            maxLength={MAX_ITEM}
            value={draft}
            aria-invalid={draft.trim() === "" || undefined}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setDraft(item.text)
                setEditing(false)
              }
            }}
          />
          <LinkFields id={`item-${item.id}`} link={link} label={label} onLink={setLink} onLabel={setLabel} showError={tried} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!draft.trim() || update.isPending}>
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setDraft(item.text)
                setEditing(false)
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p className="flex-1 text-sm font-medium whitespace-pre-line">
          {item.text}
          {item.link && (
            <>
              {" "}
              <PointLink link={item.link} label={linkLabel(item.link_label)} />
            </>
          )}
        </p>
      )}

      {!editing && (
        <div className="flex shrink-0 gap-1 self-end sm:self-start">
          <Button
            id={`item-${item.id}-up`}
            variant="ghost"
            size="icon-sm"
            disabled={index === 0}
            aria-label={`Move ${position} up`}
            onClick={() => onMove(-1)}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            id={`item-${item.id}-down`}
            variant="ghost"
            size="icon-sm"
            disabled={index === total - 1}
            aria-label={`Move ${position} down`}
            onClick={() => onMove(1)}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
          <Button
            id={`item-${item.id}-editbtn`}
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${position}`}
            onClick={startEditing}
          >
            <PencilIcon aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete ${position}`}
            disabled={remove.isPending}
            onClick={() =>
              // The row unmounts once the list refreshes, so use the promise
              // (mutate's callbacks don't run after unmount).
              remove.mutateAsync(item.id).then(
                () => {
                  toast.success(`Deleted ${position}.`)
                  document.getElementById(`add-${item.kind}`)?.focus()
                },
                () => toast.error("Couldn't delete it. Try again."),
              )
            }
          >
            <Trash2Icon aria-hidden />
          </Button>
        </div>
      )}
    </li>
  )
}

function AddItem({ entry, kind, siblings }: { entry: LibraryEntry; kind: LibraryItemKind; siblings: LibraryItem[] }) {
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [withLink, setWithLink] = useState(false)
  const [link, setLink] = useState("")
  const [linkText, setLinkText] = useState("")
  const [tried, setTried] = useState(false)
  const add = useAddItem(entry.id)
  const label = ITEM_KIND_LABEL[kind]
  const id = `add-${kind}`

  async function submit() {
    const value = text.trim()
    if (!value) {
      setError(`Write the ${label.one} first.`)
      return
    }
    setTried(true)
    if (linkError(link)) return
    const fields = linkFields(link, linkText)
    // Clear straight away so the next point can be typed while this one saves.
    setText("")
    setLink("")
    setLinkText("")
    setWithLink(false)
    setTried(false)
    setError(null)
    document.getElementById(id)?.focus()
    try {
      await add.mutateAsync({ kind, text: value, siblings, ...fields })
    } catch {
      // Put the text back unless something new has been typed since.
      setText((current) => current || value)
      toast.error("Couldn't add it. Try again.")
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-2 border-2 border-pow-black bg-pow-off-white p-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <Label htmlFor={id}>Add {label.one === "point" ? "a key point" : `a${/^[aeiou]/.test(label.one) ? "n" : ""} ${label.one}`}</Label>
      <Textarea
        id={id}
        rows={2}
        maxLength={MAX_ITEM}
        value={text}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        onChange={(e) => {
          setText(e.target.value)
          if (error) setError(null)
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
        placeholder={kind === "achievement" ? "e.g. Cut checkout drop-off by 18% by redesigning the payment step" : undefined}
      />
      <p id={`${id}-hint`} className="text-sm font-medium text-pow-muted">
        Press Enter to add. Shift+Enter starts a new line.
      </p>
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-2 text-sm font-bold">
          <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
          {error}
        </p>
      )}
      {withLink ? (
        <LinkFields id={id} link={link} label={linkText} onLink={setLink} onLabel={setLinkText} showError={tried} />
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => {
            setWithLink(true)
            requestAnimationFrame(() => document.getElementById(`${id}-link`)?.focus())
          }}
        >
          + Add link
        </Button>
      )}
      <Button type="submit" variant="outline" className="self-start" disabled={add.isPending}>
        {add.isPending ? "Adding…" : `Add ${label.one}`}
      </Button>
    </form>
  )
}
