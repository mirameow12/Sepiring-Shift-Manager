// The signed-in person, available to every page.
// profile = the staff document: { id, name, appRole: 'manager' | 'staff', position, outletId, ... }
let profile = null;

export function setProfile(p) { profile = p; }
export function getProfile() { return profile; }
export function isManager() { return profile?.appRole === 'manager'; }
