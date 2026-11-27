// The generated `Client` and `Components.Schemas` come from openapi.json at build time.
// openapi.json links to packages/contracts/openapi/openapi.json, the one schema source.

import Foundation
import OpenAPIRuntime

/// The OpenAPI specification version of the document the client is generated from (its `openapi`
/// field, `OPENAPI_VERSION` in @repo/contracts); a test keeps them equal.
public enum StudioAPIInfo {
  public static let openAPIVersion = "3.1.0"
}

/// Reads Moca Studio timestamps with or without fractional seconds (`…T07:13:00Z`, `…T07:13:00.000Z`)
/// and writes them with milliseconds. The server sends JavaScript dates, which always carry
/// milliseconds; the runtime's default `.iso8601` transcoder would reject them.
public struct APIDateTranscoder: DateTranscoder {
  private static let withFraction = Date.ISO8601FormatStyle(includingFractionalSeconds: true)
  private static let withoutFraction = Date.ISO8601FormatStyle()

  public init() {}

  public func encode(_ date: Date) throws -> String {
    date.formatted(Self.withFraction)
  }

  public func decode(_ string: String) throws -> Date {
    if let date = try? Date(string, strategy: Self.withFraction) { return date }
    if let date = try? Date(string, strategy: Self.withoutFraction) { return date }
    throw DecodingError.dataCorrupted(
      .init(codingPath: [], debugDescription: "Expected an ISO 8601 timestamp, got \(string)"))
  }
}

extension Configuration {
  /// The configuration every Moca Studio client should use: `Client(serverURL:configuration: .studio, transport:)`.
  public static var studio: Configuration {
    Configuration(dateTranscoder: APIDateTranscoder())
  }
}
