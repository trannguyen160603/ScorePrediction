import XCTest
import SwiftData
@testable import ScorePrediction

@MainActor
final class DomainMappingTests: XCTestCase {
    private func fixture() throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle(for: DomainMappingTests.self).url(forResource: "domain", withExtension: "json"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }
    private func data(_ name: String) throws -> Data { try JSONSerialization.data(withJSONObject: fixture()[name]!) }
    private func decoded<T: Decodable>(_ name: String, as type: T.Type) throws -> T { try WireCodec.decoder().decode(type, from: data(name)) }

    func testEverySharedDTOCompilesAndMapsIntoSwiftData() throws {
        let container = try ServerCache.container(inMemory: true)
        let context = ModelContext(container)
        XCTAssertEqual(try CacheMapper.apply(decoded("workspace", as: WorkspaceDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("adminProfile", as: AdminProfileDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("membership", as: MembershipDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("league", as: LeagueDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("team", as: TeamDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("match", as: MatchDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("scoreOdd", as: ScoreOddDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("player", as: PlayerDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("betEntry", as: BetEntryDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("auditEvent", as: AuditEventDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("dailyReportExport", as: DailyReportExportDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("syncJob", as: SyncJobDTO.self), in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(decoded("sessionInfo", as: SessionInfoDTO.self), in: context), .inserted)
        XCTAssertEqual(try context.fetchCount(FetchDescriptor<CachedMatch>()), 1)
    }

    func testMoneyUsesExactInt64StringsThroughJSONAndCache() throws {
        let dto = try decoded("betEntry", as: BetEntryDTO.self)
        XCTAssertEqual(dto.coins.value, Int64.max)
        XCTAssertEqual(dto.multiplierSnapshot.value, 730)
        XCTAssertEqual(dto.multiplierScale.value, 100)
        let container = try ServerCache.container(inMemory: true)
        let context = ModelContext(container)
        try CacheMapper.apply(dto, in: context)
        let cached = try XCTUnwrap(context.fetch(FetchDescriptor<CachedBetEntry>()).first)
        let restored = try WireCodec.decoder().decode(BetEntryDTO.self, from: cached.payload)
        XCTAssertEqual(restored, dto)
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: cached.payload) as? [String: Any])
        XCTAssertEqual(object["coins"] as? String, "9223372036854775807")
        for raw in ["9223372036854775808", "-1", "01", "+1", "1.5"] {
            XCTAssertThrowsError(try WireCodec.decoder().decode(Int64String.self, from: JSONEncoder().encode(raw)))
        }
        XCTAssertThrowsError(try WireCodec.decoder().decode(Int64String.self, from: Data("123".utf8)))
        XCTAssertThrowsError(try WireCodec.decoder().decode(PositiveInt64String.self, from: Data("\"0\"".utf8)))
        XCTAssertThrowsError(try WireCodec.decoder().decode(MultiplierScale.self, from: Data("1000".utf8)))
    }

    func testVersionOrderAndConflictingSnapshotsDoNotOverwriteCache() throws {
        let container = try ServerCache.container(inMemory: true)
        let context = ModelContext(container)
        let original = try decoded("match", as: MatchDTO.self)
        XCTAssertEqual(try CacheMapper.apply(original, in: context), .inserted)
        XCTAssertEqual(try CacheMapper.apply(original, in: context), .unchanged)
        var update = try XCTUnwrap(fixture()["match"] as? [String: Any])
        update["notes"] = "Changed at same version"
        let conflicting = try WireCodec.decoder().decode(MatchDTO.self, from: JSONSerialization.data(withJSONObject: update))
        XCTAssertThrowsError(try CacheMapper.apply(conflicting, in: context))
        update["version"] = 2
        update["deletedAt"] = "2026-12-08T00:00:00.000Z"
        let tombstone = try WireCodec.decoder().decode(MatchDTO.self, from: JSONSerialization.data(withJSONObject: update))
        XCTAssertEqual(try CacheMapper.apply(tombstone, in: context), .updated)
        XCTAssertEqual(try CacheMapper.apply(original, in: context), .ignoredOlderVersion)
        let cached = try XCTUnwrap(context.fetch(FetchDescriptor<CachedMatch>()).first)
        XCTAssertEqual(cached.version, 2)
        XCTAssertNotNil(cached.deletedAt)
        XCTAssertEqual(try WireCodec.decoder().decode(MatchDTO.self, from: cached.payload), tombstone)
    }

    func testWorkspaceScopesAndAccountPartitionRequirement() throws {
        XCTAssertThrowsError(try ServerCache.container())
        XCTAssertNotEqual(ServerCache.storeURL(for: UUID()), ServerCache.storeURL(for: UUID()))
        let container = try ServerCache.container(inMemory: true)
        let context = ModelContext(container)
        let original = try decoded("match", as: MatchDTO.self)
        var other = try XCTUnwrap(fixture()["match"] as? [String: Any])
        other["workspaceId"] = UUID().uuidString
        let second = try WireCodec.decoder().decode(MatchDTO.self, from: JSONSerialization.data(withJSONObject: other))
        try CacheMapper.apply(original, in: context)
        try CacheMapper.apply(second, in: context)
        let records = try context.fetch(FetchDescriptor<CachedMatch>())
        XCTAssertEqual(records.count, 2)
        XCTAssertEqual(Set(records.map(\.cacheKey)).count, 2)
        XCTAssertEqual(Set(records.compactMap(\.workspaceId)).count, 2)
    }

    func testRequestEncodingUsesExplicitNullsAndServerControlledFieldsStayAbsent() throws {
        let source = try decoded("betEntry", as: BetEntryDTO.self)
        let request = CreateBetEntryRequest(playerId: source.playerId, scoreOddId: source.scoreOddId, coins: source.coins, note: nil)
        let encoded = try WireCodec.encoder().encode(request)
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: encoded) as? [String: Any])
        XCTAssertTrue(object["note"] is NSNull)
        XCTAssertEqual(object["coins"] as? String, "9223372036854775807")
        XCTAssertNil(object["workspaceId"])
        XCTAssertNil(object["multiplierSnapshot"])
        let original = try decoded("match", as: MatchDTO.self)
        let wire = try XCTUnwrap(JSONSerialization.jsonObject(with: WireCodec.encoder().encode(original)) as? [String: Any])
        XCTAssertTrue(wire["awayTeamId"] is NSNull)
        XCTAssertTrue(wire["deletedAt"] is NSNull)
    }

    func testInvalidDatesAndEnumsAreRejected() throws {
        var invalid = try XCTUnwrap(fixture()["match"] as? [String: Any])
        invalid["matchDate"] = "not-a-date"
        XCTAssertThrowsError(try WireCodec.decoder().decode(MatchDTO.self, from: JSONSerialization.data(withJSONObject: invalid)))
        invalid["matchDate"] = "2026-12-07T00:00:00Z"
        invalid["matchStatus"] = "unrecognized"
        XCTAssertThrowsError(try WireCodec.decoder().decode(MatchDTO.self, from: JSONSerialization.data(withJSONObject: invalid)))
    }
}
