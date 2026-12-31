use diwan_domain::{Approval, Frontier, Observation, Recovery, reconcile};

#[test]
fn delayed_commit_after_empty_lookup_does_not_resend() {
    let absent = |earlier_writes_settled| Observation::Absent {
        earlier_writes_settled,
    };
    assert_eq!(reconcile(absent(false), false), Recovery::Hold);
    assert_eq!(reconcile(Observation::Confirmed, true), Recovery::Settle);
    assert_eq!(reconcile(absent(true), false), Recovery::RecheckAdmission);
    assert_eq!(
        reconcile(Observation::Unknown, true),
        Recovery::RecheckAdmission
    );
    assert_eq!(reconcile(Observation::Unknown, false), Recovery::Hold);
}

#[test]
fn expiry_and_escalation_survive_replay_and_late_decisions() {
    use Approval::*;
    for (escalate, expected) in [(false, Expired), (true, Escalated)] {
        let stored = Pending.decide(42, 42, None, escalate, true, false);
        assert_eq!(stored, expected);
        assert_eq!(
            stored.decide(43, 42, Some(true), false, true, true),
            expected
        );
    }
    assert_eq!(
        Pending.decide(41, 42, Some(true), false, true, false),
        Pending
    );
    assert_eq!(
        Pending.decide(41, 42, Some(true), false, true, true),
        Approved
    );
    assert_eq!(
        Pending.decide(41, 42, Some(false), false, true, true),
        Denied
    );
}

#[test]
fn loss_of_the_only_current_copy_keeps_data_sealed() {
    let restored = Frontier {
        policy: 3,
        revocations: 5,
        deletions: 7,
    };
    assert!(!restored.caught_up(None));
    assert!(!restored.caught_up(Some(&Frontier {
        revocations: 6,
        ..restored
    })));
    assert!(!restored.caught_up(Some(&Frontier {
        deletions: 8,
        ..restored
    })));
    assert!(restored.caught_up(Some(&restored)));
}
