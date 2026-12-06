import AppKit
import Foundation

@main
enum MacClipboardTests {
    private static func sampleTIFF(width: Int, height: Int) -> Data {
        let rep = NSBitmapImageRep(
            bitmapDataPlanes: nil,
            pixelsWide: width,
            pixelsHigh: height,
            bitsPerSample: 8,
            samplesPerPixel: 4,
            hasAlpha: true,
            isPlanar: false,
            colorSpaceName: .deviceRGB,
            bytesPerRow: 0,
            bitsPerPixel: 0
        )!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        NSColor.systemOrange.setFill()
        NSRect(x: 0, y: 0, width: width, height: height).fill()
        NSGraphicsContext.restoreGraphicsState()
        return rep.tiffRepresentation!
    }

    static func main() {
        let tempDir = FileManager.default.temporaryDirectory.appendingPathComponent("mac-clipboard-tests-\(UUID().uuidString)")
        try! FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let tiff = sampleTIFF(width: 24, height: 18)
        let pb = NSPasteboard.withUniqueName()
        defer { pb.releaseGlobally() }

        // 1. WeChat / Photos / Paste.app style: unreadable/missing image file URL + direct TIFF on same item.
        let missingWeChatURL = tempDir.appendingPathComponent("84db7245.jpg")
        let wechatItem = NSPasteboardItem()
        wechatItem.setString(missingWeChatURL.absoluteString, forType: .fileURL)
        wechatItem.setData(tiff, forType: .tiff)
        pb.clearContents()
        precondition(pb.writeObjects([wechatItem]))
        let wechatURLs = pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        precondition(wechatURLs.count == 1)
        precondition(MacClipboard.shouldPreferDirectImageOverFiles(pb, urls: wechatURLs),
                     "WeChat-style image pasteboard (file-url + tiff) should prefer direct raster image")
        switch MacClipboard.directImagePNG(pb) {
        case .png(let png):
            let decoded = NSBitmapImageRep(data: png)!
            precondition(decoded.pixelsWide == 24 && decoded.pixelsHigh == 18, "decoded PNG dimensions mismatch")
        default:
            preconditionFailure("expected direct PNG from WeChat-style pasteboard")
        }

        // 2. Unreadable non-image extension temp file + direct TIFF should still fall back to direct image.
        let unreadableDat = tempDir.appendingPathComponent("cache-blob.dat")
        let blobItem = NSPasteboardItem()
        blobItem.setString(unreadableDat.absoluteString, forType: .fileURL)
        blobItem.setData(tiff, forType: .tiff)
        pb.clearContents()
        precondition(pb.writeObjects([blobItem]))
        let blobURLs = pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        precondition(MacClipboard.shouldPreferDirectImageOverFiles(pb, urls: blobURLs),
                     "unreadable file URL with embedded TIFF should fall back to direct image")

        // 3. Finder-style copy of an image file: ONLY file-url, NO direct raster image type.
        let readablePNG = tempDir.appendingPathComponent("figure1.png")
        let pngData = NSBitmapImageRep(data: tiff)!.representation(using: .png, properties: [:])!
        try! pngData.write(to: readablePNG)
        pb.clearContents()
        precondition(pb.writeObjects([readablePNG as NSURL]))
        let finderImageURLs = pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        precondition(finderImageURLs.count == 1)
        precondition(!MacClipboard.hasDirectRasterImage(pb), "Finder file URL copy must not look like a direct raster image")
        precondition(!MacClipboard.shouldPreferDirectImageOverFiles(pb, urls: finderImageURLs),
                     "Finder copy of figure1.png must stay on file transfer path")

        // 4. Readable PDF file with an attached preview TIFF must remain a file transfer.
        let readablePDF = tempDir.appendingPathComponent("paper.pdf")
        try! Data("%PDF-1.4\n".utf8).write(to: readablePDF)
        let pdfItem = NSPasteboardItem()
        pdfItem.setString(readablePDF.absoluteString, forType: .fileURL)
        pdfItem.setData(tiff, forType: .tiff)
        pb.clearContents()
        precondition(pb.writeObjects([pdfItem]))
        let pdfURLs = pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        precondition(!MacClipboard.shouldPreferDirectImageOverFiles(pb, urls: pdfURLs),
                     "readable PDF with preview TIFF must remain a file transfer")

        // 5. Multiple files must stay on file transfer path.
        pb.clearContents()
        precondition(pb.writeObjects([readablePNG as NSURL, readablePDF as NSURL]))
        let multiURLs = pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        precondition(multiURLs.count == 2)
        precondition(!MacClipboard.shouldPreferDirectImageOverFiles(pb, urls: multiURLs),
                     "multi-file selection must stay on file transfer path")

        // 6. Direct image without any file URL (e.g. screenshot) decodes to PNG cleanly.
        let shotItem = NSPasteboardItem()
        shotItem.setData(pngData, forType: .png)
        pb.clearContents()
        precondition(pb.writeObjects([shotItem]))
        switch MacClipboard.imagePNG(pb) {
        case .png(let out):
            let decoded = NSBitmapImageRep(data: out)!
            precondition(decoded.pixelsWide == 24 && decoded.pixelsHigh == 18)
        default:
            preconditionFailure("expected direct PNG for screenshot pasteboard")
        }

        // 7. Rich text with embedded TIFF must NOT prefer image over rich text.
        let rtfItem = NSPasteboardItem()
        rtfItem.setString("{\\rtf1 hello}", forType: .rtf)
        rtfItem.setString("hello", forType: .string)
        rtfItem.setString(missingWeChatURL.absoluteString, forType: .fileURL)
        rtfItem.setData(tiff, forType: .tiff)
        pb.clearContents()
        precondition(pb.writeObjects([rtfItem]))
        let rtfURLs = pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        precondition(!MacClipboard.shouldPreferDirectImageOverFiles(pb, urls: rtfURLs),
                     "rich text pasteboard must not prefer image")

        // 8. Readable image file fallback converts image files to PNG and ignores non-image files.
        switch MacClipboard.imageFilePNG(readablePNG) {
        case .png(let out):
            let decoded = NSBitmapImageRep(data: out)!
            precondition(decoded.pixelsWide == 24 && decoded.pixelsHigh == 18)
        default:
            preconditionFailure("expected imageFilePNG to decode readable PNG file")
        }
        switch MacClipboard.imageFilePNG(readablePDF) {
        case .none: break
        default: preconditionFailure("imageFilePNG must ignore non-image files")
        }
        switch MacClipboard.imageFilePNG(missingWeChatURL) {
        case .none: break
        default: preconditionFailure("imageFilePNG must ignore missing files")
        }

        print("MacClipboardTests: all checks passed")
    }
}
