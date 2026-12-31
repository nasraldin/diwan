//! Pure decisions for the Diwan core. Adapters supply authenticated evidence.
//! Recheck facts inside the owning transaction before committing an effect.
#![forbid(unsafe_code)]

#[derive(Debug, PartialEq, Eq)]
pub enum Observation {
    Confirmed,
    Unknown,
    Absent { earlier_writes_settled: bool },
}

#[derive(Debug, PartialEq, Eq)]
pub enum Recovery {
    Settle,
    Hold,
    RecheckAdmission,
}

/// The provider must still cover this exact key, scope and payload.
/// Rechecking admission includes current policy, budget and the target lease.
pub fn reconcile(observation: Observation, identical_key_protected: bool) -> Recovery {
    match observation {
        Observation::Confirmed => Recovery::Settle,
        Observation::Absent {
            earlier_writes_settled: true,
        } => Recovery::RecheckAdmission,
        _ if identical_key_protected => Recovery::RecheckAdmission,
        _ => Recovery::Hold,
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Approval {
    Pending,
    Approved,
    Denied,
    Expired,
    Escalated,
}

impl Approval {
    /// Evaluate only authenticated replies for the exact subject and revision.
    /// Escalation creates a separate request. Terminal decisions are immutable.
    pub fn decide(
        self,
        now: u64,
        expiry: u64,
        reply: Option<bool>,
        escalate: bool,
        in_app_required: bool,
        in_app: bool,
    ) -> Self {
        if self != Self::Pending {
            return self;
        }
        if now >= expiry {
            return if escalate {
                Self::Escalated
            } else {
                Self::Expired
            };
        }
        match reply {
            Some(true) if !in_app_required || in_app => Self::Approved,
            Some(false) => Self::Denied,
            _ => Self::Pending,
        }
    }
}

/// An older backup can supply data. A trusted, independent head establishes
/// which policies, revocations and deletions must have been replayed.
#[derive(Debug, PartialEq, Eq)]
pub struct Frontier {
    pub policy: u64,
    pub revocations: u64,
    pub deletions: u64,
}

impl Frontier {
    pub fn caught_up(&self, trusted_head: Option<&Self>) -> bool {
        trusted_head == Some(self)
    }
}
