import Testing
import Foundation
@testable import ScorePrediction

@MainActor
struct EntryFormattingTests {
    @Test func parsesScaledMultipliersWithoutFloatingPoint() {
        #expect(EntryFormatting.scaledMultiplier("7.30") == 730)
        #expect(EntryFormatting.scaledMultiplier("7,3") == 730)
        #expect(EntryFormatting.scaledMultiplier("0.01") == 1)
        #expect(EntryFormatting.scaledMultiplier("1000000") == 100_000_000)
        for invalid in ["0", "-1", "1.234", "nan", "1e4", "1,000.00", "1000000.01", ""] {
            #expect(EntryFormatting.scaledMultiplier(invalid) == nil)
        }
    }
}
