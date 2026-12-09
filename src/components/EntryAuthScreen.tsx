import React, {type FormEvent, useEffect, useRef, useState} from 'react';
import {AmbientSnakeCanvas} from './AmbientSnakeCanvas';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  EmailLookupResult,
  FocalAuthSession,
  RoleAuthSession,
  loginWithFocalEmail,
  loginWithRolePassword,
  lookupPortalEmail,
} from '../services/accessAuth';

interface EntryAuthScreenProps {
  onFocalAuthenticated: (session: FocalAuthSession) => void;
  onRoleAuthenticated: (session: RoleAuthSession) => void;
}

type AuthMode = 'focal' | 'staff';

export const EntryAuthScreen: React.FC<EntryAuthScreenProps> = ({
  onFocalAuthenticated,
  onRoleAuthenticated,
}) => {
  const [authMode, setAuthMode] = useState<AuthMode>('focal');

  // Ponto Focal (E-mail)
  const [email, setEmail] = useState('');
  const [emailLookup, setEmailLookup] = useState<
    (EmailLookupResult & {checkedEmail: string}) | null
  >(null);
  const [lookupPending, setLookupPending] = useState(false);
  const [focalPassword, setFocalPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showFocalPasswords, setShowFocalPasswords] = useState(false);

  // Dev / KeyUser
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPassword, setShowStaffPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const focalPasswordRef = useRef<HTMLInputElement>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const isEmailMatched =
    Boolean(emailLookup?.registered) &&
    emailLookup?.checkedEmail === normalizedEmail;

  // Verifica automaticamente o e-mail assim que um formato válido é digitado para expandir a abertura abaixo
  useEffect(() => {
    if (authMode !== 'focal') return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      if (emailLookup) setEmailLookup(null);
      return;
    }

    if (emailLookup?.checkedEmail === normalizedEmail) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLookupPending(true);
      try {
        const res = await lookupPortalEmail(normalizedEmail);
        if (cancelled) return;
        if (res.registered) {
          setEmailLookup({...res, checkedEmail: normalizedEmail});
          setErrorMessage(null);
        } else {
          setEmailLookup({registered: false, checkedEmail: normalizedEmail});
        }
      } catch {
        // Ignora erro transitório durante digitação; validação completa ocorre ao continuar
      } finally {
        if (!cancelled) setLookupPending(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authMode, normalizedEmail, emailLookup]);

  const handleModeSwitch = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMessage(null);
  };

  const handleFocalSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setErrorMessage(null);

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMessage('Informe um e-mail corporativo válido.');
      return;
    }

    // Etapa 1: garante que o e-mail foi consultado e expandiu o bloco abaixo
    if (!isEmailMatched) {
      setSubmitting(true);
      try {
        const lookup = await lookupPortalEmail(normalizedEmail);
        if (!lookup.registered) {
          setEmailLookup({registered: false, checkedEmail: normalizedEmail});
          setErrorMessage(
            'E-mail não cadastrado no portal. Solicite acesso ao KeyUser.'
          );
          return;
        }
        setEmailLookup({...lookup, checkedEmail: normalizedEmail});
        window.setTimeout(() => {
          focalPasswordRef.current?.focus();
        }, 60);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Não foi possível verificar o e-mail.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Etapa 2: autentica e, no 1º acesso, cadastra a senha pessoal
    const cleanInitialOrCurrent = focalPassword.trim();
    if (!cleanInitialOrCurrent) {
      setErrorMessage(
        emailLookup?.requiresPasswordSetup
          ? 'Informe a senha inicial recebida para prosseguir.'
          : 'Digite sua senha de acesso.'
      );
      return;
    }

    if (emailLookup?.requiresPasswordSetup) {
      const cleanNew = newPassword.trim();
      const cleanConfirm = confirmNewPassword.trim();
      if (cleanNew.length < 4) {
        setErrorMessage('Sua nova senha pessoal deve ter pelo menos 4 caracteres.');
        return;
      }
      if (cleanNew !== cleanConfirm) {
        setErrorMessage('A confirmação da nova senha não confere.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const session = await loginWithFocalEmail({
        email: normalizedEmail,
        password: cleanInitialOrCurrent,
        newPassword: emailLookup?.requiresPasswordSetup
          ? newPassword.trim()
          : undefined,
      });
      onFocalAuthenticated(session);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Não foi possível entrar no portal.'
      );
      setFocalPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStaffSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const clean = staffPassword.trim();
    if (!clean) {
      setErrorMessage('Digite a senha de acesso.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const session = await loginWithRolePassword(clean);
      onRoleAuthenticated(session);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Senha incorreta. Verifique e tente novamente.'
      );
      setStaffPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative isolate min-h-[125vh] portal-canvas flex flex-col items-center justify-center p-4">
      <AmbientSnakeCanvas />
      <img
        src="/assets/mbrf-logo.png"
        alt="MBRF"
        className="pointer-events-none fixed left-6 top-6 z-10 h-20 w-20 object-contain"
      />
      <div className="relative z-10 w-full max-w-md entry-auth-card border border-slate-200 rounded-2xl shadow-xl overflow-hidden animate-view-enter">

        <div className="bg-[#0F2B5B] px-6 py-6 text-white">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/10 text-blue-100 text-[11px] font-semibold uppercase tracking-wider mb-3">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Acesso segmentado por Grupo e Perfil</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            Gerenciador de Tarefas - ADM&CO
          </h1>
          <p className="text-xs text-blue-100/85 mt-1">
            Abrir Forms, mudar Prioridades e Gerenciar Demandas.
          </p>
        </div>

        <div className="px-6 pt-5">
          <div
            role="tablist"
            aria-label="Tipo de acesso"
            className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'focal'}
              onClick={() => handleModeSwitch('focal')}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                authMode === 'focal'
                  ? 'bg-[#0F2B5B] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Ponto Focal</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'staff'}
              onClick={() => handleModeSwitch('staff')}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                authMode === 'staff'
                  ? 'bg-[#0F2B5B] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Dev / KeyUser</span>
            </button>
          </div>
        </div>

        {authMode === 'focal' ? (
          <form onSubmit={handleFocalSubmit} className="p-6 space-y-4">
            <div>
              <label
                htmlFor="portal-focal-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                E-mail corporativo *
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="portal-focal-email"
                  type="email"
                  autoFocus
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setErrorMessage(null);
                    setFocalPassword('');
                    setNewPassword('');
                    setConfirmNewPassword('');
                  }}
                  placeholder="nome.sobrenome@mbrf.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
                />
              </div>
              {lookupPending && (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Verificando cadastro...
                </p>
              )}
            </div>

            {/* Abertura expansível abaixo do e-mail para cadastro de senha (1º acesso) ou login */}
            {isEmailMatched && emailLookup && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5 animate-panel-fade">
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                  <div className="flex items-start gap-2 min-w-0">
                    <UserCheck className="h-4 w-4 text-[#0F2B5B] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {emailLookup.name || normalizedEmail}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {emailLookup.requiresPasswordSetup
                          ? 'Primeiro acesso identificado. Cadastre sua senha pessoal abaixo.'
                          : 'Informe sua senha pessoal para entrar.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowFocalPasswords((prev) => !prev)}
                    aria-label={
                      showFocalPasswords ? 'Ocultar senhas' : 'Mostrar senhas'
                    }
                    className="p-1 text-slate-500 hover:text-slate-800 rounded shrink-0"
                  >
                    {showFocalPasswords ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="portal-focal-password"
                    className="block text-[11px] font-semibold text-slate-700 mb-1"
                  >
                    {emailLookup.requiresPasswordSetup
                      ? 'Senha inicial de acesso *'
                      : 'Sua senha *'}
                  </label>
                  <div className="relative">
                    <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={focalPasswordRef}
                      id="portal-focal-password"
                      type={showFocalPasswords ? 'text' : 'password'}
                      autoComplete="current-password"
                      maxLength={128}
                      required
                      value={focalPassword}
                      onChange={(e) => {
                        setFocalPassword(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder={
                        emailLookup.requiresPasswordSetup
                          ? 'Digite a senha inicial fornecida pelo KeyUser'
                          : 'Digite sua senha'
                      }
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
                    />
                  </div>
                </div>

                {emailLookup.requiresPasswordSetup && (
                  <>
                    <div>
                      <label
                        htmlFor="portal-focal-new-password"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Cadastre sua nova senha pessoal *
                      </label>
                      <input
                        id="portal-focal-new-password"
                        type={showFocalPasswords ? 'text' : 'password'}
                        autoComplete="new-password"
                        maxLength={128}
                        required
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="Mínimo de 4 caracteres"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="portal-focal-confirm-password"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Confirmar nova senha *
                      </label>
                      <input
                        id="portal-focal-confirm-password"
                        type={showFocalPasswords ? 'text' : 'password'}
                        autoComplete="new-password"
                        maxLength={128}
                        required
                        value={confirmNewPassword}
                        onChange={(e) => {
                          setConfirmNewPassword(e.target.value);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="Repita a nova senha"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {errorMessage && (
              <p
                role="alert"
                className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
              >
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !normalizedEmail}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F2B5B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173B7A] disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
            >
              {isEmailMatched ? (
                emailLookup?.requiresPasswordSetup ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {submitting
                        ? 'Salvando senha...'
                        : 'Cadastrar senha e entrar'}
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    <span>{submitting ? 'Validando...' : 'Entrar no Portal'}</span>
                  </>
                )
              ) : (
                <>
                  <span>{submitting ? 'Verificando...' : 'Continuar'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleStaffSubmit} className="p-6 space-y-5">
            <div>
              <label
                htmlFor="portal-staff-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Senha de acesso (Dev ou KeyUser) *
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="portal-staff-password"
                  type={showStaffPassword ? 'text' : 'password'}
                  autoFocus
                  autoComplete="current-password"
                  maxLength={128}
                  required
                  value={staffPassword}
                  onChange={(event) => {
                    setStaffPassword(event.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Digite a senha de Dev ou KeyUser..."
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2B5B]/20 focus:border-[#0F2B5B]"
                />
                <button
                  type="button"
                  onClick={() => setShowStaffPassword((prev) => !prev)}
                  aria-label={
                    showStaffPassword ? 'Ocultar senha' : 'Mostrar senha'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showStaffPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errorMessage && (
                <p
                  role="alert"
                  className="mt-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                >
                  {errorMessage}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !staffPassword.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F2B5B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173B7A] disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
            >
              <Lock className="h-4 w-4" />
              <span>{submitting ? 'Validando...' : 'Entrar no Portal'}</span>
            </button>
          </form>
        )}

        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
          
          <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#0F2B5B]">Versão 1.7</span>
        </div>
      </div>
    </div>
  );
};
