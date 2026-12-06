import AppKit
import UniformTypeIdentifiers

enum MacClipboard {
    enum ImageResult {
        case none
        case png(Data)
        case tooLarge
    }

    static let maxImageBytes = 20 * 1024 * 1024
    static let maxImagePixels = 40_000_000

    static func isDirectRasterImageType(_ type: NSPasteboard.PasteboardType) -> Bool {
        if type == .png || type == .tiff { return true }
        guard let ut = UTType(type.rawValue) else { return false }
        return ut.conforms(to: .image) && !ut.conforms(to: .icns) && !ut.conforms(to: .ico) && !ut.conforms(to: .svg)
    }

    static func prioritizedImageTypes(_ types: [NSPasteboard.PasteboardType]) -> [NSPasteboard.PasteboardType] {
        var ordered: [NSPasteboard.PasteboardType] = []
        if types.contains(.png) { ordered.append(.png) }
        if types.contains(.tiff) { ordered.append(.tiff) }
        for type in types where type != .png && type != .tiff && isDirectRasterImageType(type) {
            ordered.append(type)
        }
        return ordered
    }

    static func hasRichText(_ board: NSPasteboard) -> Bool {
        guard let types = board.types else { return false }
        return types.contains(.rtf) || types.contains(.rtfd)
    }

    static func hasDirectRasterImage(_ board: NSPasteboard) -> Bool {
        guard let items = board.pasteboardItems, items.count == 1, let item = items.first else { return false }
        return !prioritizedImageTypes(item.types).isEmpty
    }

    static func isImageFileURL(_ url: URL) -> Bool {
        guard url.isFileURL else { return false }
        let ext = url.pathExtension
        guard !ext.isEmpty, let ut = UTType(filenameExtension: ext) else { return false }
        return ut.conforms(to: .image) && !ut.conforms(to: .svg)
    }

    static func isReadableLocalEntry(_ url: URL) -> Bool {
        guard url.isFileURL, url.host == nil || url.host == "" || url.host == "localhost" else { return false }
        guard let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .isDirectoryKey, .isSymbolicLinkKey]),
              values.isSymbolicLink != true,
              values.isRegularFile == true || values.isDirectory == true else { return false }
        return FileManager.default.isReadableFile(atPath: url.path)
    }

    // Apps such as WeChat, Photos, Messages, Mail, and clipboard managers often
    // place BOTH a sandboxed/temporary public.file-url (for example under
    // ~/Library/Containers/..., blocked by macOS App Data privacy with EPERM)
    // AND the decoded raster bitmap (public.tiff / public.png) on the same
    // pasteboard item. Finder file copies do not attach direct raster image
    // data. Preferring the embedded bitmap avoids TCC failures and broken
    // temp-file URLs while preserving Finder file transfers.
    static func shouldPreferDirectImageOverFiles(_ board: NSPasteboard, urls: [URL]) -> Bool {
        guard urls.count == 1, !hasRichText(board), hasDirectRasterImage(board) else { return false }
        let url = urls[0]
        return isImageFileURL(url) || !isReadableLocalEntry(url)
    }

    private static func bestBitmapRep(from data: Data, preferNSImage: Bool) -> NSBitmapImageRep? {
        if !preferNSImage {
            let reps = NSBitmapImageRep.imageReps(with: data).compactMap { $0 as? NSBitmapImageRep }
            if let best = reps.max(by: { Int64($0.pixelsWide) * Int64($0.pixelsHigh) < Int64($1.pixelsWide) * Int64($1.pixelsHigh) }) {
                return best
            }
            if let rep = NSBitmapImageRep(data: data) { return rep }
            return NSImage(data: data)?.tiffRepresentation.flatMap(NSBitmapImageRep.init(data:))
        }
        return NSImage(data: data)?.tiffRepresentation.flatMap(NSBitmapImageRep.init(data:))
            ?? NSBitmapImageRep(data: data)
    }

    static func encodeBitmapPNG(_ bitmap: NSBitmapImageRep) -> ImageResult {
        guard bitmap.pixelsWide > 0, bitmap.pixelsHigh > 0 else { return .none }
        guard bitmap.pixelsWide <= maxImagePixels / bitmap.pixelsHigh,
              let png = bitmap.representation(using: .png, properties: [:]),
              png.count <= maxImageBytes else {
            return .tooLarge
        }
        return .png(png)
    }

    static func directImagePNG(_ board: NSPasteboard) -> ImageResult {
        guard let items = board.pasteboardItems, items.count == 1, let item = items.first else { return .none }
        for type in prioritizedImageTypes(item.types) {
            guard let data = item.data(forType: type), !data.isEmpty else { continue }
            if let bitmap = bestBitmapRep(from: data, preferNSImage: type != .png && type != .tiff) {
                return encodeBitmapPNG(bitmap)
            }
        }
        return .none
    }

    static func imageFilePNG(_ url: URL) -> ImageResult {
        guard isImageFileURL(url), isReadableLocalEntry(url),
              let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey]),
              values.isRegularFile == true, values.isSymbolicLink != true,
              let size = values.fileSize, size > 0, size <= 100 * 1024 * 1024 else {
            return .none
        }
        guard let image = NSImage(contentsOf: url),
              let tiff = image.tiffRepresentation,
              let bitmap = NSBitmapImageRep(data: tiff) else {
            return .none
        }
        return encodeBitmapPNG(bitmap)
    }

    static func imagePNG(_ board: NSPasteboard) -> ImageResult {
        switch directImagePNG(board) {
        case .png(let data): return .png(data)
        case .tooLarge: return .tooLarge
        case .none: break
        }
        guard let image = NSImage(pasteboard: board),
              let tiff = image.tiffRepresentation,
              let bitmap = NSBitmapImageRep(data: tiff) else {
            return .none
        }
        return encodeBitmapPNG(bitmap)
    }
}
