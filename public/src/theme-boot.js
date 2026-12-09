// Aplica o tema salvo antes da primeira pintura, para a tela não piscar.
try {
  var s = JSON.parse(localStorage.getItem('volta:v1:settings') || '{}');
  var t = s.theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : (s.theme || 'dark');
  document.documentElement.dataset.theme = t;
} catch (e) { /* sem acesso ao armazenamento: fica no tema escuro */ }
