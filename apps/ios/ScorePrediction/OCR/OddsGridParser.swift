import Foundation
import CoreGraphics

enum OCRDraftWarning: String, Sendable { case lowConfidence, ambiguous }
struct OddsDraftRow: Identifiable, Sendable {
    let id = UUID()
    let text: String
    let boundingBox: CGRect
    var confidence: Float
    var home = ""
    var away = ""
    var isOther = false
    var multiplier = ""
    var warnings: [OCRDraftWarning] = []
    var pairingCandidates: [String] = []
    var label: String { isOther ? "otherScore" : "\(Int(home) ?? -1)-\(Int(away) ?? -1)" }
    @MainActor var isValid: Bool { EntryFormatting.scaledMultiplier(multiplier) != nil && (isOther || (Int(home).map { (0...99).contains($0) } == true && Int(away).map { (0...99).contains($0) } == true)) }
}
@MainActor
enum OddsGridParser {
    private static let score = try! NSRegularExpression(pattern: #"(?<![0-9])([0-9]{1,2})\s*[-:–]\s*([0-9]{1,2})(?![0-9])|(?i:other(?:\s+score)?|tỷ\s*số\s*khác|ty\s*so\s*khac)"#)
    private static let number = try! NSRegularExpression(pattern: #"(?<![0-9.,])(-?[0-9]+(?:[.,][0-9]{1,2})?)(?![0-9.,])"#)
    static func parse(_ tokens: [RecognizedOddsText]) -> [OddsDraftRow] {
        var rows: [OddsDraftRow] = []
        for token in tokens.sorted(by: { abs($0.boundingBox.midY - $1.boundingBox.midY) < 0.015 ? $0.boundingBox.minX < $1.boundingBox.minX : $0.boundingBox.midY > $1.boundingBox.midY }) {
            let ns = token.text as NSString
            let matches = score.matches(in: token.text, range: NSRange(location: 0, length: ns.length))
            for (index, match) in matches.enumerated() {
                let nextStart = index + 1 < matches.count ? matches[index + 1].range.location : ns.length
                let tailRange = NSRange(location: match.range.location + match.range.length, length: nextStart - match.range.location - match.range.length)
                let tail = ns.substring(with: tailRange)
                let values = numbers(tail)
                var row = OddsDraftRow(text: ns.substring(with: NSRange(location: match.range.location, length: nextStart - match.range.location)), boundingBox: CGRect(x: token.boundingBox.minX + token.boundingBox.width * Double(match.range.location) / Double(max(1, ns.length)), y: token.boundingBox.minY, width: token.boundingBox.width * Double(nextStart - match.range.location) / Double(max(1, ns.length)), height: token.boundingBox.height), confidence: token.confidence)
                if match.range(at: 1).location != NSNotFound {
                    row.home = ns.substring(with: match.range(at: 1)); row.away = ns.substring(with: match.range(at: 2))
                } else { row.isOther = true }
                if !values.isEmpty {
                    row.multiplier = values[0]; row.pairingCandidates = values
                    if values.count > 1 { row.warnings.append(.ambiguous) }
                } else {
                    let candidates = tokens.filter { candidate in
                        let text = candidate.text as NSString
                        return score.firstMatch(in: candidate.text, range: NSRange(location: 0, length: text.length)) == nil && !numbers(candidate.text).isEmpty
                    }
                    let horizontal = candidates.filter { $0.boundingBox.minX >= row.boundingBox.minX && abs($0.boundingBox.midY - row.boundingBox.midY) < max(0.025, row.boundingBox.height * 0.8) }
                    let nearby = horizontal.isEmpty ? candidates.filter { abs($0.boundingBox.midX - row.boundingBox.midX) < max(0.05, row.boundingBox.width) && row.boundingBox.midY - $0.boundingBox.midY > 0 && row.boundingBox.midY - $0.boundingBox.midY < 0.15 } : horizontal
                    let sorted = nearby.sorted { distance($0.boundingBox, row.boundingBox) < distance($1.boundingBox, row.boundingBox) }
                    row.pairingCandidates = sorted.prefix(3).map(\.text)
                    if let best = sorted.first {
                        row.confidence = min(token.confidence, best.confidence)
                        row.multiplier = numbers(best.text).first ?? ""
                        if best.confidence < 0.8 { row.warnings.append(.lowConfidence) }
                        if sorted.count > 1 && abs(distance(sorted[0].boundingBox, row.boundingBox) - distance(sorted[1].boundingBox, row.boundingBox)) < 0.04 { row.warnings.append(.ambiguous) }
                    }
                }
                if token.confidence < 0.8 { row.warnings.append(.lowConfidence) }
                rows.append(row)
            }
        }
        return rows
    }
    private static func numbers(_ text: String) -> [String] { let ns = text as NSString; return number.matches(in: text, range: NSRange(location: 0, length: ns.length)).map { ns.substring(with: $0.range(at: 1)) } }
    private static func distance(_ a: CGRect, _ b: CGRect) -> Double { hypot(a.midX - b.midX, a.midY - b.midY) }
}
