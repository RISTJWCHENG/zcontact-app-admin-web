import Array "mo:base/Array";
import Principal "mo:base/Principal";
import Text "mo:base/Text";
import Time "mo:base/Time";

persistent actor class Dashboard(initialAdmin : Principal) {
  public type Role = { #owner; #editor; #auditor };
  public type Result<T> = { #ok : T; #err : Text };
  public type Presets = {
    appName : Text;
    landingPage : { #chats; #communities; #channels };
    theme : { #systemDefault; #light; #dark };
    density : { #comfortable; #compact };
    accentColor : Text;
    showChannelIcons : Bool;
    showOnlineStatus : Bool;
    allowMessageRequests : Bool;
    showReadReceipts : Bool;
  };
  public type AuditEvent = {
    id : Nat;
    actorPrincipal : Principal;
    action : { #updatePresets; #grantRole; #revokeRole };
    target : Text;
    reason : Text;
    timestampNs : Int;
  };

  assert not Principal.isAnonymous(initialAdmin);

  var roles : [(Principal, Role)] = [(initialAdmin, #owner)];
  var presets : Presets = {
    appName = "zcontact";
    landingPage = #chats;
    theme = #systemDefault;
    density = #comfortable;
    accentColor = "#5b50d6";
    showChannelIcons = true;
    showOnlineStatus = true;
    allowMessageRequests = true;
    showReadReceipts = false;
  };
  var revision : Nat = 0;
  var auditEvents : [AuditEvent] = [];
  var nextEvent : Nat = 1;

  func roleOf(principal : Principal) : ?Role {
    for ((member, role) in roles.vals()) {
      if (member == principal) return ?role;
    };
    null
  };

  func canEdit(principal : Principal) : Bool {
    switch (roleOf(principal)) {
      case (?#owner or ?#editor) true;
      case (_) false;
    }
  };

  func validReason(reason : Text) : Bool {
    Text.size(reason) <= 240 and Text.size(Text.trim(reason, #char(' '))) > 0
  };

  func validColor(color : Text) : Bool {
    if (Text.size(color) != 7 or not Text.startsWith(color, #char('#'))) return false;
    var first = true;
    for (c in color.chars()) {
      if (first) first := false
      else if (not ((c >= '0' and c <= '9') or (c >= 'a' and c <= 'f') or (c >= 'A' and c <= 'F'))) return false;
    };
    true
  };

  func recordEvent(caller : Principal, action : { #updatePresets; #grantRole; #revokeRole }, target : Text, reason : Text) {
    let event : AuditEvent = {
      id = nextEvent;
      actorPrincipal = caller;
      action;
      target;
      reason;
      timestampNs = Time.now();
    };
    nextEvent += 1;
    let length = if (auditEvents.size() < 500) auditEvents.size() + 1 else 500;
    auditEvents := Array.tabulate<AuditEvent>(length, func(index) {
      if (index == 0) event else auditEvents[index - 1]
    });
  };

  public shared query ({ caller }) func myRole() : async ?Role {
    roleOf(caller)
  };

  public shared query ({ caller }) func getPresets() : async Result<{ value : Presets; revision : Nat }> {
    if (roleOf(caller) == null) return #err("Access denied.");
    #ok({ value = presets; revision })
  };

  public shared ({ caller }) func updatePresets(value : Presets, expectedRevision : Nat, reason : Text) : async Result<Nat> {
    if (not canEdit(caller)) return #err("Access denied.");
    if (expectedRevision != revision) return #err("Presets have changed. Reload and retry.");
    let name = Text.trim(value.appName, #char(' '));
    if (Text.size(name) == 0 or Text.size(name) > 60 or not validColor(value.accentColor) or not validReason(reason)) {
      return #err("Invalid app name, accent color, or reason.");
    };
    presets := { value with appName = name };
    revision += 1;
    recordEvent(caller, #updatePresets, "App presets", reason);
    #ok(revision)
  };

  public shared query ({ caller }) func getRoles() : async Result<[(Principal, Role)]> {
    if (roleOf(caller) != ?#owner) return #err("Access denied.");
    #ok(roles)
  };

  public shared ({ caller }) func setRole(target : Principal, role : ?Role, reason : Text) : async Result<()> {
    if (roleOf(caller) != ?#owner) return #err("Access denied.");
    if (target == initialAdmin or Principal.isAnonymous(target) or role == ?#owner or not validReason(reason)) {
      return #err("Invalid target, role, or reason.");
    };
    let existing = roleOf(target);
    if (existing == role) return #ok(());
    if (existing == null and roles.size() >= 128) return #err("Role limit reached.");
    let remaining = Array.filter<(Principal, Role)>(roles, func(entry) { entry.0 != target });
    switch (role) {
      case (?granted) {
        roles := Array.append<(Principal, Role)>(remaining, [(target, granted)]);
        recordEvent(caller, #grantRole, Principal.toText(target), reason);
      };
      case null {
        roles := remaining;
        recordEvent(caller, #revokeRole, Principal.toText(target), reason);
      };
    };
    #ok(())
  };

  public shared query ({ caller }) func getAudit(before : ?Nat, limit : Nat) : async Result<[AuditEvent]> {
    if (roleOf(caller) == null) return #err("Access denied.");
    if (limit == 0 or limit > 100) return #err("Limit must be between 1 and 100.");
    let matching = switch (before) {
      case (?id) Array.filter<AuditEvent>(auditEvents, func(event) { event.id < id });
      case null auditEvents;
    };
    let length = if (matching.size() < limit) matching.size() else limit;
    #ok(Array.tabulate<AuditEvent>(length, func(index) { matching[index] }))
  };
}
