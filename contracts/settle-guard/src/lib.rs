#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, String, Symbol, symbol_short};

/// On-chain guard registry for SettleGuard intents.
/// The contract attests intent lifecycle state (LOCKED → SETTLED | REFUNDED)
/// anchored to the escrow + Gaian tx bundle. It does NOT custody funds:
/// custody lives in Trustless Work (or the labeled native hold). Admin-gated
/// transitions prevent third parties from rewriting recorded state.
#[contracttype]
#[derive(PartialEq)]
pub enum GuardState {
    Locked,
    Settled,
    Refunded,
}

#[contracttype]
pub struct IntentRecord {
    pub state: GuardState,
    pub payer: Address,
    /// Amount in token stroops (7 decimals).
    pub amount: i128,
    pub expiry: u64,
}

#[contract]
pub struct SettleGuard;

#[contractimpl]
impl SettleGuard {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&symbol_short!("admin"), &admin);
    }

    fn require_admin(env: &Env) {
        let admin: Address = env.storage().instance().get(&symbol_short!("admin")).unwrap();
        admin.require_auth();
    }

    pub fn register(env: Env, intent_id: String, payer: Address, amount: i128, expiry: u64) {
        Self::require_admin(&env);
        if env.storage().persistent().has(&intent_id) {
            panic!("intent already registered");
        }
        let record = IntentRecord { state: GuardState::Locked, payer, amount, expiry };
        env.storage().persistent().set(&intent_id, &record);
        env.events().publish((symbol_short!("guard"), symbol_short!("lock")), intent_id);
    }

    pub fn settle(env: Env, intent_id: String) {
        Self::transition(&env, &intent_id, GuardState::Settled);
        env.events().publish((symbol_short!("guard"), symbol_short!("settle")), intent_id);
    }

    pub fn refund(env: Env, intent_id: String) {
        Self::transition(&env, &intent_id, GuardState::Refunded);
        env.events().publish((symbol_short!("guard"), symbol_short!("refund")), intent_id);
    }

    pub fn get(env: Env, intent_id: String) -> Option<IntentRecord> {
        env.storage().persistent().get(&intent_id)
    }

    fn transition(env: &Env, intent_id: &String, next: GuardState) {
        Self::require_admin(env);
        let mut record: IntentRecord = env
            .storage()
            .persistent()
            .get(intent_id)
            .expect("intent not registered");
        if record.state != GuardState::Locked {
            panic!("intent is not Locked");
        }
        record.state = next;
        env.storage().persistent().set(intent_id, &record);
    }
}
