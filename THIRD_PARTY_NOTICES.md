# Third-party content and licensing scope

The root [MIT License](./LICENSE) applies to original PORTUGUESA TV source code only. It does not grant permission to use third-party content or materials whose redistribution rights have not been established.

## Repositories and their use

| Repository | Use in PORTUGUESA TV | License / attribution note |
|---|---|---|
| [Electron](https://github.com/electron/electron) | Desktop runtime, app window, IPC and preload. | MIT, per the dependency metadata. |
| [electron-builder](https://github.com/electron-userland/electron-builder) | Packages the Linux `.deb` and desktop application. | MIT, per the dependency metadata. |
| [hls.js](https://github.com/video-dev/hls.js) | Plays HLS streams in the renderer. | Apache-2.0. |
| [mpegts.js](https://github.com/xqq/mpegts.js) | Plays MPEG-TS streams in the renderer. | Apache-2.0. |
| [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) | Supplies the FFmpeg executable used by the local stream relay. | GPL-3.0-or-later according to the package metadata; the bundled FFmpeg notice is `data/resources/app/service/ffmpeg-LICENSE.txt`. |
| [consumet/api](https://github.com/consumet/api) and the legacy [prince-ao/consumet-api](https://github.com/prince-ao/consumet-api) reference | `consumet/api` is the optional self-hosted HTTP backend. `service/consumet.js` adapts FlixHQ provider behavior for direct mode and names the legacy repo as its provider reference. | A separate local checkout's LICENSE says MIT, but it is not included in this repository and the current upstream license could not be independently verified. Check the upstream terms before redistributing its code. |
| [iptv-org/api](https://github.com/iptv-org/api) | Supplies channel/category metadata requested by the MovieZone fallback. | Unlicense in the upstream repository. This does not grant rights to streams linked by that metadata. |
| [iptv-org/iptv](https://github.com/iptv-org/iptv) | Supplies M3U channel-list fallbacks, including country and category lists. | Unlicense in the upstream repository. Stream rights remain with their respective providers. |

### Legacy source and update references

- The project notes describe the desktop app as an adaptation of **Xuper Port webOS**. Earlier package metadata pointed to [Jeremy200045/XuperTV-PC](https://github.com/Jeremy200045/XuperTV-PC); that is historical provenance, not a runtime dependency. Its current source/license could not be verified during this review. The MIT license in this repository must not be assumed to relicense code or assets derived from that project.
- `data/resources/app/service/updater.js` contains a GitHub Releases lookup for `Jeremy200045/PORTUGUESA TV-webOS-Desktop`. That reference belongs to the legacy webOS OTA updater, not Electron packaging or the desktop auto-update mechanism.
- A local checkout of [cristianco7/XUPER-HYDRA-PORT-WEBOS](https://github.com/cristianco7/XUPER-HYDRA-PORT-WEBOS) exists beside this repository, but it is not tracked, imported, or declared as a dependency of PORTUGUESA TV. Its own license excludes some graphics.

In particular, the following are excluded from that license unless a separate license or written permission says otherwise:

- Artwork, logos, icons, screenshots, wallpapers, fonts, posters, and thumbnails, including files under `data/resources/app/ui/assets/`, `data/resources/app/ui/images/`, `data/resources/app/build/`, and `diseño/`.
- Channel/catalog data, M3U playlists, stream URLs, and media provided by external services, including `ar_lista.m3u` and `data/resources/app/service/catalog-backup/`.
- Third-party libraries, binaries, trademarks, and brand names. Their respective owners' terms apply; see package metadata and bundled notices such as `data/resources/app/service/ffmpeg-LICENSE.txt`.

These files are present in the repository's existing public history. This notice does not establish that they may be redistributed, and it does not remove earlier copies. Obtain permission or verify applicable licenses before copying or distributing them.
