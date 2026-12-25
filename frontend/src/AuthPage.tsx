import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { login, register, getCaptcha, setToken } from './api';

interface Props {
  onAuthSuccess: () => void;
}

export default function AuthPage({ onAuthSuccess }: Props) {
  const { t, i18n } = useTranslation('auth');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaId, setCaptchaId] = useState('');
  const [captchaImg, setCaptchaImg] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const toggleLang = () => {
    i18n.changeLanguage(i18n.language === 'zh' ? 'en' : 'zh');
  };

  const loadCaptcha = useCallback(async () => {
    try {
      const data = await getCaptcha();
      setCaptchaId(data.captcha_id);
      setCaptchaImg(data.image_base64);
      setCaptchaAnswer('');
    } catch {
      setError(t('captchaLoadError'));
    }
  }, [t]);

  useEffect(() => {
    if (mode === 'register') loadCaptcha();
  }, [mode, loadCaptcha]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await login(username, password);
        setToken(res.access_token);
        onAuthSuccess();
      } else {
        await register(username, password, captchaId, captchaAnswer);
        setMode('login');
        setError('');
      }
    } catch (err: any) {
      setError(err.message || t('operationFailed'));
      if (mode === 'register') loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <video className="bg-video" autoPlay loop muted playsInline poster="/bg-video-poster.png">
        <source src="/bg-video.mp4" type="video/mp4" />
      </video>
      <div className="bg-overlay" />
      <button className="lang-switch" onClick={toggleLang} title="Switch Language">
        {i18n.language === 'zh' ? 'EN' : '中文'}
      </button>
      <div className="auth-card">
        <div className="auth-brand">{t('brandName')}</div>
        <div className="auth-header">
          <h1>{mode === 'login' ? t('loginTitle') : t('registerTitle')}</h1>
          <p>{mode === 'login' ? t('loginSubtitle') : t('registerSubtitle')}</p>
        </div>
        <form onSubmit={handleSubmit} className="auth-form">
          <div className="field">
            <label>{t('usernameLabel')}</label>
            <input type="text" value={username} onChange={(e) => setUsername(e.target.value)}
              placeholder={t('usernamePlaceholder')} required minLength={3} autoComplete="username" />
          </div>
          <div className="field">
            <label>{t('passwordLabel')}</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder={t('passwordPlaceholder')} required minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </div>
          {mode === 'register' && (
            <div className="field captcha-field">
              <label>{t('captchaLabel')}</label>
              <div className="captcha-row">
                {captchaImg && (
                  <img src={`data:image/png;base64,${captchaImg}`} alt="captcha" className="captcha-img"
                    onClick={loadCaptcha} title={t('captchaRefresh')} />
                )}
                <input type="text" value={captchaAnswer} onChange={(e) => setCaptchaAnswer(e.target.value)}
                  placeholder={t('captchaPlaceholder')} required autoComplete="off" />
              </div>
            </div>
          )}
          {error && <div className="error-msg">{error}</div>}
          <button type="submit" disabled={loading} className="submit-btn">
            {loading ? t('processing') : mode === 'login' ? t('loginBtn') : t('registerBtn')}
          </button>
        </form>
        <div className="auth-switch">
          {mode === 'login' ? (
            <span>{t('noAccount')} <button type="button" onClick={() => { setMode('register'); setError(''); }}>{t('switchToRegister')}</button></span>
          ) : (
            <span>{t('hasAccount')} <button type="button" onClick={() => { setMode('login'); setError(''); }}>{t('switchToLogin')}</button></span>
          )}
        </div>
      </div>
    </div>
  );
}
