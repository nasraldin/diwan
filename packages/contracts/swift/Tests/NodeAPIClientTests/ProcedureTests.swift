import NodeAPIClient
import XCTest

/// The generated Connect client calls the schema's procedures (Apple platforms only).
final class ProcedureTests: XCTestCase {
    func testTheClientCallsTheGetHealthProcedure() {
        let spec = App_System_V1_SystemServiceClient.Metadata.Methods.getHealth
        XCTAssertEqual(spec.service, "app.system.v1.SystemService")
        XCTAssertEqual(spec.name, "GetHealth")
    }

    func testClientExposesTheNodeProcedures() {
        typealias Auth = App_Auth_V1_AuthServiceClient.Metadata.Methods
        typealias Devices = App_Devices_V1_DeviceServiceClient.Metadata.Methods
        typealias Events = App_Events_V1_EventServiceClient.Metadata.Methods
        typealias Owner = App_Owner_V1_OwnerServiceClient.Metadata.Methods
        typealias People = App_People_V1_PeopleServiceClient.Metadata.Methods
        typealias Runners = App_Runners_V1_RunnerServiceClient.Metadata.Methods
        typealias Runs = App_Runs_V1_RunServiceClient.Metadata.Methods
        typealias System = App_System_V1_SystemServiceClient.Metadata.Methods
        typealias Usage = App_Usage_V1_UsageServiceClient.Metadata.Methods
        typealias Workspaces = App_Workspaces_V1_WorkspaceServiceClient.Metadata.Methods

        let methods = [
            Auth.getAuthStatus, Auth.createFirstAccount, Auth.signInWithPassword, Auth.refresh,
            Auth.signOut, Auth.signInWithRecoveryCode, Auth.getPasskeySignInOptions,
            Auth.signInWithPasskey, Auth.getUnlockOptions, Auth.unlock,
            Auth.getPasskeyRegistrationOptions, Auth.addPasskey, Auth.startTotpEnrolment,
            Auth.confirmTotp, Auth.disableTotp, Auth.regenerateRecoveryCodes,
            Devices.listDevices, Devices.confirmDevice, Devices.revokeDevice,
            Events.listEvents, Events.streamEvents,
            Owner.getOwner, Owner.updateOwner,
            People.invite, People.acceptInvitation, People.changeRole, People.removePerson,
            Runners.createRunnerEnrollment, Runners.enrollRunner, Runners.listRunners,
            Runners.revokeRunner, Runners.listProviderAccounts,
            Runs.listRuns, Runs.getRun, Runs.listRunEvents, Runs.startRun, Runs.pauseRun, Runs.resumeRun,
            Runs.stopRun,
            System.getHealth,
            Usage.getUsage,
            Workspaces.listWorkspaces, Workspaces.createWorkspace,
        ]
        XCTAssertEqual(Set(methods.map(\.path)).count, 43)
        XCTAssertEqual(methods.filter { $0.type != .unary }, [Events.streamEvents])
        XCTAssertEqual(Events.streamEvents.type, .serverStream)
        XCTAssertEqual(Runners.enrollRunner.path, "app.runners.v1.RunnerService/EnrollRunner")
    }
}
