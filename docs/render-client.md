# The render client

The code in [src/render/](../src/render/) sends your frames to the render API, waits while the video is made, and shows it when it's done. It has no React in it; [useRender.ts](../src/render/useRender.ts) is the thin layer that hands its state to the page.

## A render, start to finish

```mermaid
sequenceDiagram
  participant U as You
  participant S as Shotlify (browser)
  participant A as Render API
  U->>S: Create slideshow
  S->>A: POST /jobs (the frames, with upload progress)
  A-->>S: 202 with the job's id
  Note over S: the id is saved for this tab
  loop every few seconds
    S->>A: GET /jobs/:id
    A-->>S: queued / rendering / done / failed
  end
  S->>A: the player streams /jobs/:id/video
  U->>S: Download slideshow
  S->>A: GET /jobs/:id/video?download=1
  Note over A: the job is deleted once the download finishes
  Note over S: the saved id is forgotten too
```

The browser talks to the API directly. Nothing goes through Shotlify's own server, so there's no upload size limit or timeout from a hosting platform in the way.

## The states

The page draws itself from one state value. Every arrow below is something the client does on its own or something you pressed.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> uploading: Create
  idle --> queued: reload with a saved job
  uploading --> queued: the API accepts it
  uploading --> rejected: refused, or no connection
  rejected --> uploading: queue full: one automatic retry
  queued --> rendering
  rendering --> done
  queued --> failed
  rendering --> failed
  queued --> lost: the API doesn't know the job
  rendering --> lost: the API doesn't know the job
  queued --> unreachable: no answers for too long
  rendering --> unreachable: no answers for too long
  unreachable --> queued: Try again
  done --> idle: Edit frames
  failed --> uploading: Create again
  lost --> uploading: Create again
  rejected --> uploading: Create again
```

- **Reload mid-render:** the job's id is kept in `sessionStorage`, so the page picks the same job back up. It's gone when the tab closes.
- **Lost:** the API restarted, or the job expired. Your frames are still in the page, so creating again is one click.
- **Unreachable:** the job may be fine; the page just can't hear back. Try again asks about the same job.
- **Queue full:** the API says when to try again, and the client waits and tries once by itself. After that, it's your call.
- **No blind retries of an upload.** Sending the frames twice could make two jobs, so a failed upload waits for you.

## When a status check goes wrong

```mermaid
flowchart TD
  A[Ask how the job is doing] --> B{Answer}
  B -->|queued or rendering| C[Wait a moment, ask again] --> A
  B -->|done or failed| D[Stop]
  B -->|the API's own not_found| E[Lost: forget the job]
  B -->|no answer in time, a network error,<br/>or an answer that breaks the contract| F{Failing for too long?}
  F -->|no| G[Wait longer each time, ask again] --> A
  F -->|yes| H[Unreachable: show Try again]
  B -->|the page stopped it| I[Ignore it]
```

Only the API's own `not_found` means the job is gone. A 404 from anything else on the way (a proxy, a wrong address) counts as trouble reaching it, and the page keeps trying.

## What's checked

- **Every answer is checked against the contract** ([contract.ts](../src/render/contract.ts), copied from the API) before the page uses it.
- **Job ids are checked** before they go into an address, including the one saved in `sessionStorage`.
- **No cookies or credentials** are sent to the API.
- **Late answers are ignored.** If you reset or start again while a request is still out, its answer can't overwrite the newer state.

## Changing the contract

[contract.ts](../src/render/contract.ts) and [contract.schema.json](../src/render/contract.schema.json) are copies. Change them in the API, run its `pnpm contract`, and copy both files here. A spec fails if they're edited here or don't match each other.
