import Foundation
import Vision
import ImageIO

nonisolated struct RecognizedOddsText: Sendable {
    let text: String
    let boundingBox: CGRect
    let confidence: Float
}
@MainActor
protocol OddsTextRecognizing { func recognize(_ data: Data) async throws -> [RecognizedOddsText] }
@MainActor
final class OCRTextRecognitionService: OddsTextRecognizing {
    func recognize(_ data: Data) async throws -> [RecognizedOddsText] {
        guard data.count <= 12 * 1024 * 1024 else { throw CocoaError(.fileReadTooLarge) }
        return try await Task.detached(priority: .userInitiated) {
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = false
            let supported = try request.supportedRecognitionLanguages()
            request.recognitionLanguages = ["en-US", "vi-VN"].filter(supported.contains)
            let handler = VNImageRequestHandler(data: data, options: [:])
            try handler.perform([request])
            return (request.results ?? []).compactMap { observation in
                guard let candidate = observation.topCandidates(1).first else { return nil }
                return RecognizedOddsText(text: candidate.string, boundingBox: observation.boundingBox, confidence: candidate.confidence)
            }
        }.value
    }
}
