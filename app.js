// LLPS ACCOUNT SYSTEM
const SUPABASE_URL = 'https://obrywfeikgnetzycenvn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_sCfE7J6Wxes9YEhouwo1Hg_fH759ITH';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

async function llpsAuth() {
  const { data: { session } } = await supabaseClient.auth.getSession();

  if (session) {
    showAccount(session.user);
  } else {
    showLogin();
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session) showAccount(session.user);
    else showLogin();
  });
}

function showLogin() {
  let panel = document.getElementById('llps-auth');
  if (!panel) {
    panel = document.createElement('section');
    panel.id = 'llps-auth';
    panel.innerHTML = `
      <div class="auth-card">
        <h2>LLPS Music</h2>
        <p>Sign in or create your account.</p>
        <input id="auth-email" type="email" placeholder="Email address">
        <input id="auth-password" type="password" placeholder="Password">
        <button id="auth-signin">Sign in</button>
        <button id="auth-signup">Create account</button>
        <p id="auth-message"></p>
      </div>`;
    document.body.append(panel);

    document.getElementById('auth-signin').onclick = () => authSubmit('signin');
    document.getElementById('auth-signup').onclick = () => authSubmit('signup');
  }

  panel.style.display = 'grid';
}

function showAccount(user) {
  const panel = document.getElementById('llps-auth');
  if (panel) panel.remove();

  let account = document.getElementById('llps-account');
  if (!account) {
    account = document.createElement('div');
    account.id = 'llps-account';
    document.body.append(account);
  }

  account.innerHTML = `
    <span>${user.email}</span>
    <button id="llps-logout">Log out</button>`;

  document.getElementById('llps-logout').onclick = async () => {
    await supabaseClient.auth.signOut();
  };
}

async function authSubmit(action) {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const message = document.getElementById('auth-message');

  if (!email || !password) {
    message.textContent = 'Enter your email and password.';
    return;
  }

  message.textContent = 'Please wait...';

  const result = action === 'signup'
    ? await supabaseClient.auth.signUp({ email, password })
    : await supabaseClient.auth.signInWithPassword({ email, password });

  if (result.error) {
    message.textContent = result.error.message;
  } else if (action === 'signup') {
    message.textContent = 'Account created! Check your email to confirm it.';
  }
}

llpsAuth();
