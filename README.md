# Shotlify
Convert screenshots snapped from a video into a video slideshow with transitions. Useful for wedding videos, without having to pay AI or a human to manually make one for you.

Half-way running on https://slideshow-sigma.vercel.app/. Slideshow creation will only work locally if you link to node_images_to_slideshow, or your own equivalent service.

1. Upload a single or multiple videos.
2. Take screenshots, or upload your own images. 
3. Get a slideshow back from the images/screenshots. You'll need `node_images_to_slideshow` or a similar service hooked into this one, or the Create slideshow button stays off.

## To Run

- Clone the repository.
- Clone and start [node_images_to_slideshow](https://github.com/ClarkGH/node_images_to_slideshow) (`pnpm install && pnpm start`, port 4000). It needs ffmpeg installed, or run it with Docker (see its README).
- Add `NEXT_PUBLIC_RENDER_API_URL="http://localhost:4000"` to a `.env.local` file (see `.env.example`).
- Run `$ pnpm install && pnpm dev`
- Visit http://localhost:3000
- Have fun

## Docs

How the page talks to the render API, and what the Content Security Policy allows: [docs/INDEX.md](docs/INDEX.md).

## Stack

This started as a [T3 Stack](https://create.t3.gg/) project bootstrapped with `create-t3-app`. The tRPC parts are gone now: the browser talks to the render API directly.

Main libs:
- [Next.js](https://nextjs.org)
- [Tailwind CSS](https://tailwindcss.com)

## Purpose

This was originally to get my hands dirtier with services work and to not pigeon-hole myself into front-end work. Tailwind was used as a short-cut to avoid overthinking the css.

## Demo

Demo of it working end to end locally:

![Empty workspace with Add video and Add photos buttons](docs/media/shotlify-1-empty.png)

*1. The empty workspace. Add a video to start, or add your own photos.*

![A video loaded with five frames in the slideshow order strip](docs/media/shotlify-2-frames.png)

*2. A video is loaded and three moments are captured from it, with two photos added after them. The strip shows the order they'll play in; drag them or use the arrows to reorder.*

![The Create slideshow bar showing Uploading frames](docs/media/shotlify-3-busy.png)

*3. Create slideshow sends the frames to the render service. The bar at the bottom shows the upload's progress, then waits while the video is made.*

![The finished slideshow playing, with Download slideshow and Edit frames buttons](docs/media/shotlify-4-done.png)

*4. The finished slideshow plays on the page, crossfading from frame to frame. Download it to keep it, or go back and edit the frames.*

## Licensing and Legalese
ffMPEG falls under under the public GPL 2.0 license. 

Be advised that there are patents not currently collecting royalties, but this is subject to change. 

See patents for  H.264, AAC and MP3 encoders.

MIT Copyright © 2023 Clark Hinchcliff

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
 
THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE
