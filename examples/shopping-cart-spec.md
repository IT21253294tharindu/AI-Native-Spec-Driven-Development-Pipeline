# User Authentication Module

## Objective
Implement a secure user authentication system with signup, login, and JWT-based session management.

## User Story
1. As a new user, I want to create an account using my email and password so I can access the system.
2. As a returning user, I want to log in to my existing account.
3. As a logged-in user, I want to be able to securely manage my session.

## Business Rules
- Passwords must be at least 12 characters long and contain at least one uppercase letter, one number, and one special character.
- Email addresses must be unique in the system.
- Failed login attempts should be limited to 5 per hour per IP address.
- JWT tokens expire after 24 hours.

## Acceptance Criteria
- API endpoint `POST /api/auth/signup` created successfully.
- API endpoint `POST /api/auth/login` created successfully.
- Passwords are securely hashed using bcrypt before storage.
- Signup returns a 201 status code on success.
- Login returns a JWT token on success.
- Protected routes reject requests lacking a valid JWT token with a 401 status.

## Non-Functional Requirements
- Token validation should complete in under 10ms.
- Use PostgreSQL or MongoDB for storage.

## Out of Scope
- OAuth/Social login (Google, GitHub, etc.).
- Password reset functionality via email.
- Multi-factor authentication (MFA).
