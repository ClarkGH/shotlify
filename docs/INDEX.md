# Shotlify docs

Shotlify runs in the browser. You capture frames from your videos (or add photos), put them in order, and the render API ([node_images_to_slideshow](https://github.com/ClarkGH/node_images_to_slideshow)) turns them into an MP4 slideshow.

| Doc                                  | What's in it                                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| [render-client.md](render-client.md) | How the page sends frames to the render API, waits for the video, and recovers from a reload, a restart or a lost connection |
| [csp.md](csp.md)                     | The Content Security Policy: what the page may load, and why zod runs without `eval`                                         |

The render API has its own docs, starting at its [docs/INDEX.md](https://github.com/ClarkGH/node_images_to_slideshow/blob/main/docs/INDEX.md).
