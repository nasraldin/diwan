// Package auth holds sign-in, device sessions, users, memberships and roles (DIW-956): the port
// of apps/server/src/auth for tokens, passwords, the breached-password list, the setup code,
// device sessions and the failed-attempt lock, plus invited users and their removal. Passkeys,
// two-step codes and recovery codes are DIW-957; the API that serves this is DIW-958.
//
// Nothing here logs a password, token, key or code.
package auth
