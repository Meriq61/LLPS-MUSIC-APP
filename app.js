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
const authStyle = document.createElement('style');
authStyle.textContent = `
#llps-auth {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: grid;
  place-items: center;
  background: #090b10;
  padding: 20px;
  font-family: Arial, sans-serif;
}
.auth-card {
  width: 100%;
  max-width: 390px;
  padding: 38px;
  box-sizing: border-box;
  background: #141821;
  border: 1px solid #292f3c;
  border-radius: 18px;
  color: white;
  text-align: center;
}
.auth-card h2 {
  font-size: 30px;
  margin-bottom: 8px;
}
.auth-card p {
  color: #929baa;
  margin-bottom: 24px;
}
.auth-card input {
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 14px;
  margin: 12px 0;
  border: 1px solid #303847;
  border-radius: 9px;
  background: #0c1018;
  color: white;
  font-size: 15px;
}
.auth-card button {
  width: 100%;
  padding: 13px;
  margin-top: 12px;
  border: none;
  border-radius: 9px;
  background: #6755e8;
  color: white;
  font-size: 15px;
  font-weight: bold;
  cursor: pointer;
}
.auth-card button:hover {
  background: #7969f0;
}
#auth-message {
  margin-top: 18px;
  font-size: 13px;
}
#llps-account {
  position: fixed;
  top: 15px;
  right: 15px;
  z-index: 1000;
  color: white;
}
`;
document.head.appendChild(authStyle);
llpsAuth();
