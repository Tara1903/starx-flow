import XCTest

/// Contract tests for StarX Flow Apple source-ready targets (M24 — execute on macOS Xcode host).
final class StarXAppleContractTests: XCTestCase {
    func testEightCharacterUnambiguousOtpValidation() {
        XCTAssertNil(StarXAppleEnvironment.validateOtp("23456789"))
        XCTAssertNil(StarXAppleEnvironment.validateOtp("ABCD-EFGH"))
        XCTAssertNotNil(StarXAppleEnvironment.validateOtp("123456"))
        XCTAssertNotNil(StarXAppleEnvironment.validateOtp("ABCD0EFG")) // 0 excluded
        XCTAssertNotNil(StarXAppleEnvironment.validateOtp("ABCDOEFG")) // O excluded
        XCTAssertNotNil(StarXAppleEnvironment.validateOtp("ABCD1EFG")) // 1 excluded
        XCTAssertNotNil(StarXAppleEnvironment.validateOtp("ABCDIEFG")) // I excluded
        XCTAssertNotNil(StarXAppleEnvironment.validateOtp("ABCDLEFG")) // L excluded
    }

    func testHttpsOnlyEnforcement() {
        XCTAssertTrue(StarXAppleEnvironment.requiresHttps(URL(string: "https://starx-flow.runs-on.dev")!))
        XCTAssertFalse(StarXAppleEnvironment.requiresHttps(URL(string: "http://starx-flow.runs-on.dev")!))
    }
}
