import XCTest
import UIKit
@testable import ScorePrediction

@MainActor
final class OddsGridParserTests: XCTestCase {
    private func text(_ value: String, _ x: Double = 0.1, _ y: Double = 0.7, _ confidence: Float = 0.99) -> RecognizedOddsText {
        RecognizedOddsText(text: value, boundingBox: CGRect(x: x, y: y, width: 0.2, height: 0.04), confidence: confidence)
    }
    func testCombinedRowsAndOtherScoreAreEditableDrafts() {
        let rows = OddsGridParser.parse([text("1-0 7.30 2-1 8,20"), text("Tỷ số khác 5.50", 0.1, 0.5)])
        XCTAssertEqual(rows.count, 3)
        XCTAssertEqual(rows[0].home, "1"); XCTAssertEqual(rows[0].away, "0")
        XCTAssertEqual(EntryFormatting.scaledMultiplier(rows[0].multiplier), 730)
        XCTAssertEqual(EntryFormatting.scaledMultiplier(rows[1].multiplier), 820)
        XCTAssertTrue(rows[2].isOther); XCTAssertTrue(rows.allSatisfy(\.isValid))
    }
    func testSpatialPairingPreservesLowConfidenceAndCandidates() {
        let rows = OddsGridParser.parse([text("1-0"), text("7.30", 0.4, 0.7, 0.5)])
        XCTAssertEqual(rows[0].multiplier, "7.30")
        XCTAssertTrue(rows[0].warnings.contains(.lowConfidence))
        XCTAssertEqual(rows[0].confidence, 0.5)
        XCTAssertFalse(rows[0].pairingCandidates.isEmpty)
        XCTAssertGreaterThan(rows[0].boundingBox.width, 0)
    }
    func testMissingNegativeAndDuplicateScoresDoNotSilentlyBecomeValid() {
        let missing = OddsGridParser.parse([text("1-0")]); XCTAssertFalse(missing[0].isValid)
        let negative = OddsGridParser.parse([text("1-0 -7.30")]); XCTAssertFalse(negative[0].isValid)
        let rows = OddsGridParser.parse([text("01-0 7.30"), text("1-0 8.00", 0.1, 0.4)])
        XCTAssertEqual(rows[0].label, rows[1].label)
    }
    func testVisionRecognizesGeneratedScoreImage() async throws {
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 1000, height: 220))
        let image = renderer.image { context in
            UIColor.white.setFill(); context.fill(CGRect(x: 0, y: 0, width: 1000, height: 220))
            ("1-0  7.30" as NSString).draw(at: CGPoint(x: 50, y: 50), withAttributes: [.font: UIFont.systemFont(ofSize: 90), .foregroundColor: UIColor.black])
        }
        let data = try XCTUnwrap(image.pngData())
        let recognized = try await OCRTextRecognitionService().recognize(data)
        let rows = OddsGridParser.parse(recognized)
        XCTAssertTrue(rows.contains { $0.home == "1" && $0.away == "0" && EntryFormatting.scaledMultiplier($0.multiplier) == 730 })
    }
}
