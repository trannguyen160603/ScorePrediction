import Foundation

// Lossless signed-Int64-range nonnegative JSON string, never a JSON number.
struct Int64String: Codable, Equatable, Sendable {
    let value: Int64
    init(_ value: Int64) throws {
        guard value >= 0 else { throw WireError.invalidInteger }
        self.value = value
    }
    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        guard let value = Int64(raw), value >= 0, String(value) == raw else { throw WireError.invalidInteger }
        self.value = value
    }
    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(String(value))
    }
}

struct PositiveInt64String: Codable, Equatable, Sendable {
    let value: Int64
    init(_ value: Int64) throws {
        guard value > 0 else { throw WireError.invalidInteger }
        self.value = value
    }
    init(from decoder: Decoder) throws {
        let parsed = try Int64String(from: decoder)
        guard parsed.value > 0 else { throw WireError.invalidInteger }
        value = parsed.value
    }
    func encode(to encoder: Encoder) throws {
        try Int64String(value).encode(to: encoder)
    }
}

enum JSONValue: Codable, Equatable, Sendable {
    case object([String: JSONValue]), array([JSONValue]), string(String), number(Decimal), bool(Bool), null
    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if container.decodeNil() { self = .null }
        else if let value = try? container.decode(Bool.self) { self = .bool(value) }
        else if let value = try? container.decode(String.self) { self = .string(value) }
        else if let value = try? container.decode(Decimal.self) { self = .number(value) }
        else if let value = try? container.decode([String: JSONValue].self) { self = .object(value) }
        else { self = .array(try container.decode([JSONValue].self)) }
    }
    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .object(let value): try container.encode(value)
        case .array(let value): try container.encode(value)
        case .string(let value): try container.encode(value)
        case .number(let value): try container.encode(value)
        case .bool(let value): try container.encode(value)
        case .null: try container.encodeNil()
        }
    }
}

enum WireError: Error { case invalidInteger, invalidDate }

@MainActor
enum WireCodec {
    static func decoder() -> JSONDecoder {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let raw = try decoder.singleValueContainer().decode(String.self)
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let date = formatter.date(from: raw) { return date }
            formatter.formatOptions = [.withInternetDateTime]
            guard let date = formatter.date(from: raw) else { throw WireError.invalidDate }
            return date
        }
        return decoder
    }
    static func encoder() -> JSONEncoder {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        encoder.dateEncodingStrategy = .custom { date, encoder in
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            var container = encoder.singleValueContainer()
            try container.encode(formatter.string(from: date))
        }
        return encoder
    }
}

struct MultiplierScale: Codable, Equatable, Sendable {
    let value: Int
    init(from decoder: Decoder) throws {
        let parsed = try decoder.singleValueContainer().decode(Int.self)
        guard parsed == 100 else { throw WireError.invalidInteger }
        value = parsed
    }
    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(value)
    }
}
