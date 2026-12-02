// Auth schemas live in @erp/shared so server and client validate identically.
export {
  forgotPasswordSchema,
  magicLinkSchema,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
  type ForgotPasswordInput,
  type MagicLinkInput,
  type SignInInput,
  type SignUpInput,
  type UpdatePasswordInput,
} from '@erp/shared';
