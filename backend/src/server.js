const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const { AppError } = require('./utils/AppError');
const { errorHandler } = require('./middlewares/errorHandler');

const app = express();

// Confia no proxy reverso (Render / Nginx / Cloudflare) para identificação correta de IP
app.set('trust proxy', 1);

// 1. CORS
const prodOrigins = [
  'https://educacaomatrix.vercel.app',
  'https://educacaomatrix.com.br',
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.trim()] : [])
];

const devOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];

const allowedOrigins = process.env.NODE_ENV === 'production' ? prodOrigins : devOrigins;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('Origem não autorizada pela política de CORS.', 403));
    },
    credentials: true
  })
);

// 2. Proteção de Cabeçalhos HTTP
app.use(helmet());

// 3. Limite de Requisições (Geral e Autenticação)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Muitas requisições deste IP, tente novamente mais tarde.' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Muitas tentativas de autenticação. Aguarde 15 minutos antes de tentar novamente.'
  }
});

app.use('/api/', apiLimiter);
app.use('/api/auth/login', authLimiter);

// 4. Parsers com limite explícito contra payloads abusivos
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Rota Base
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Educação Matrix API is running' });
});

// ==========================================
// IMPORTAÇÃO DE ROTAS
// ==========================================
const authRoutes = require('./routes/authRoutes');
const planRoutes = require('./routes/planRoutes');
const institutionRoutes = require('./routes/institutionRoutes');
const studentRoutes = require('./routes/studentRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const classRoutes = require('./routes/classRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const superAdminRoutes = require('./routes/superAdminRoutes');
const reportRoutes = require('./routes/reportRoutes');
const linkRoutes = require('./routes/linkRoutes');
const teacherPanelRoutes = require('./routes/teacherPanelRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const assessmentRoutes = require('./routes/assessmentRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const closingRoutes = require('./routes/closingRoutes');
const teacherReportRoutes = require('./routes/teacherReportRoutes');
const studentPanelRoutes = require('./routes/studentPanelRoutes');
const networkRoutes = require('./routes/networkRoutes');
const managerRoutes = require('./routes/managerRoutes');
const secretaryRoutes = require('./routes/secretaryRoutes');
const pdfRoutes = require('./routes/pdfRoutes');
const financeRoutes = require('./routes/financeRoutes');

// ==========================================
// APLICAÇÃO DAS ROTAS
// ==========================================
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/institutions', institutionRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/reports', pdfRoutes);
app.use('/api/links', linkRoutes);
app.use('/api/teacher-panel', teacherPanelRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/closing', closingRoutes);
app.use('/api/teacher-reports', teacherReportRoutes);
app.use('/api/student-panel', studentPanelRoutes);
app.use('/api/network', networkRoutes);
app.use('/api/manager', managerRoutes);
app.use('/api/secretaries', secretaryRoutes);
app.use('/api/finance', financeRoutes);

// Rota não encontrada para endpoints da API
app.use('/api/*', (req, res, next) => {
  next(new AppError(`Rota não encontrada: ${req.method} ${req.originalUrl}`, 404));
});

// Middleware de erro global
app.use(errorHandler);

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`Educação Matrix API running on port ${PORT}`);
});

module.exports = app;