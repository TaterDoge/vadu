import AppKit

// 在 1024 像素画布上绘制白色底板，留出系统图标边距。程序坞另用透明的 AppIcon.icns。
let source = URL(fileURLWithPath: CommandLine.arguments[1])
let output = URL(fileURLWithPath: CommandLine.arguments[2])
guard let icon = NSImage(contentsOf: source) else { fatalError("无法读取应用图标") }
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
for points in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let pixels = points * scale
        guard let context = CGContext(
            data: nil, width: pixels, height: pixels, bitsPerComponent: 8, bytesPerRow: 0,
            space: CGColorSpace(name: CGColorSpace.sRGB)!,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else { fatalError("无法创建图标画布") }
        let ratio = CGFloat(pixels) / 1024
        context.scaleBy(x: ratio, y: ratio)
        context.setFillColor(gray: 1, alpha: 1)
        context.addPath(CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824),
                               cornerWidth: 185, cornerHeight: 185, transform: nil))
        context.fillPath()
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
        NSGraphicsContext.current?.imageInterpolation = .high
        icon.draw(in: CGRect(x: 176, y: 176, width: 672, height: 672))
        NSGraphicsContext.restoreGraphicsState()
        let suffix = scale == 2 ? "@2x" : ""
        let name = "icon_\(points)x\(points)\(suffix).png"
        let bitmap = NSBitmapImageRep(cgImage: context.makeImage()!)
        guard let png = bitmap.representation(using: .png, properties: [:]) else {
            fatalError("无法生成 \(name)")
        }
        try png.write(to: output.appendingPathComponent(name))
    }
}
