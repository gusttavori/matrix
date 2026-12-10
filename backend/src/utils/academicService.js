const prisma = require('./prisma');
const { AppError } = require('./AppError');

const DEFAULT_ACADEMIC_SETTINGS = Object.freeze({
  bimestersCount: 4,
  pointsPerPeriod: 25,
  minAverage: 6,
  minAttendance: 75
});

const ATTENDED_STATUSES = new Set(['PRESENT', 'JUSTIFIED', 'LATE']);

/**
 * Arredonda um número com precisão de casas decimais evitando drift de ponto flutuante.
 */
const roundNumber = (value, decimals = 2) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const factor = 10 ** decimals;
  return Math.round((num + Number.EPSILON) * factor) / factor;
};

/**
 * Converte valores numéricos ou Decimal do Prisma com fallback seguro.
 */
const toSafeNumber = (value, fallback = null) => {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/**
 * Calcula a média normalizada (padrão 0 a 10) com base na pontuação obtida e pontuação máxima.
 *
 * @param {number} totalScore
 * @param {number} maxScore
 * @param {number} scale
 * @returns {number}
 */
const calculateAverage = (totalScore, maxScore, scale = 10) => {
  const safeMax = toSafeNumber(maxScore, 0);
  if (safeMax <= 0) return 0;

  const safeTotal = Math.max(0, toSafeNumber(totalScore, 0));
  const safeScale = toSafeNumber(scale, 10);
  return roundNumber((safeTotal / safeMax) * safeScale, 2);
};

/**
 * Aplica a regra de recuperação paralela: prevalece a maior nota entre a regular e a recuperação.
 *
 * @param {number|null|undefined} originalGrade
 * @param {number|null|undefined} recoveryGrade
 * @returns {number}
 */
const calculateRecovery = (originalGrade, recoveryGrade) => {
  const orig = toSafeNumber(originalGrade, null);
  const rec = toSafeNumber(recoveryGrade, null);

  if (orig === null && rec === null) return 0;
  if (orig === null) return Math.max(0, rec);
  if (rec === null) return Math.max(0, orig);

  return Math.max(0, orig, rec);
};

/**
 * Calcula o percentual de frequência (0 a 100).
 *
 * @param {number} presentClasses
 * @param {number} totalClasses
 * @returns {number}
 */
const calculateAttendance = (presentClasses, totalClasses) => {
  const safeTotal = toSafeNumber(totalClasses, 0);
  if (safeTotal <= 0) return 100;

  const safePresent = Math.min(safeTotal, Math.max(0, toSafeNumber(presentClasses, 0)));
  return Math.round((safePresent / safeTotal) * 100);
};

/**
 * Consolida uma lista de registros de chamada segundo a regra única da plataforma
 * (PRESENT, JUSTIFIED e LATE contam como presença; ABSENT conta como falta).
 *
 * @param {Array<{ status: string }>} attendances
 */
const summarizeAttendances = (attendances = []) => {
  const totalClasses = attendances.length;
  let attendedClasses = 0;
  let absences = 0;
  let justifiedAbsences = 0;
  let lateCount = 0;

  for (const att of attendances) {
    if (att.status === 'ABSENT') {
      absences += 1;
    } else if (ATTENDED_STATUSES.has(att.status)) {
      attendedClasses += 1;
      if (att.status === 'JUSTIFIED') justifiedAbsences += 1;
      if (att.status === 'LATE') lateCount += 1;
    }
  }

  return {
    totalClasses,
    attendedClasses,
    absences,
    justifiedAbsences,
    lateCount,
    attendancePercentage: calculateAttendance(attendedClasses, totalClasses)
  };
};

/**
 * Consolida notas de uma disciplina/período considerando recuperação paralela,
 * pontuação bruta, pontuação proporcional ao bimestre e média normalizada (0 a 10).
 *
 * @param {Array<Object>} grades
 * @param {number} pointsPerPeriod
 */
const calculateSubjectGrades = (grades = [], pointsPerPeriod = 25) => {
  let rawScore = 0;
  let maxPossibleScore = 0;
  let gradedCount = 0;

  for (const g of grades) {
    const hasValue = g.value !== null && g.value !== undefined;
    const hasRecovery = g.recoveryGrade !== null && g.recoveryGrade !== undefined;

    if (!hasValue && !hasRecovery) continue;
    if (g.status && g.status !== 'GRADED' && !hasRecovery) continue;

    const effectiveGrade = calculateRecovery(g.value, g.recoveryGrade);
    const maxGrade = toSafeNumber(g.assessment?.maxGrade, 0);

    rawScore += effectiveGrade;
    maxPossibleScore += maxGrade;
    gradedCount += 1;
  }

  const roundedRaw = roundNumber(rawScore, 2);
  const roundedMax = roundNumber(maxPossibleScore, 2);
  const normalizedAverage = calculateAverage(roundedRaw, roundedMax, 10);
  const periodPoints =
    roundedMax > 0
      ? calculateAverage(roundedRaw, roundedMax, toSafeNumber(pointsPerPeriod, 25))
      : 0;

  return {
    rawScore: roundedRaw,
    maxPossibleScore: roundedMax,
    periodPoints,
    normalizedAverage,
    gradedCount
  };
};

/**
 * Determina se o aluno está elegível para recuperação final com base na média mínima.
 *
 * @param {number} finalAverage
 * @param {number} minAverage
 * @returns {boolean}
 */
const isEligibleForRecovery = (finalAverage, minAverage) => {
  return toSafeNumber(finalAverage, 0) < toSafeNumber(minAverage, DEFAULT_ACADEMIC_SETTINGS.minAverage);
};

/**
 * Avalia a situação acadêmica padronizada do aluno.
 */
const evaluateAcademicStatus = ({
  average,
  attendancePercentage,
  minAverage = DEFAULT_ACADEMIC_SETTINGS.minAverage,
  minAttendance = DEFAULT_ACADEMIC_SETTINGS.minAttendance
}) => {
  const safeAvg = toSafeNumber(average, 0);
  const safeAtt = toSafeNumber(attendancePercentage, 100);
  const reqAvg = toSafeNumber(minAverage, DEFAULT_ACADEMIC_SETTINGS.minAverage);
  const reqAtt = toSafeNumber(minAttendance, DEFAULT_ACADEMIC_SETTINGS.minAttendance);

  if (safeAtt < reqAtt) {
    return 'REPROVADO_FALTA';
  }
  if (safeAvg < reqAvg) {
    return 'EM_RECUPERACAO';
  }
  return 'APROVADO';
};

/**
 * Recupera as configurações acadêmicas da instituição para o ano letivo,
 * normalizando tipos numéricos e aplicando padrões da matriz quando ausentes.
 *
 * @param {number} institutionId
 * @param {number} schoolYear
 */
const getAcademicSettings = async (institutionId, schoolYear) => {
  const instId = parseInt(institutionId, 10);
  const year = parseInt(schoolYear, 10) || new Date().getUTCFullYear();

  if (!Number.isInteger(instId) || instId <= 0) {
    throw new AppError('Instituição inválida ao carregar parâmetros acadêmicos.', 400);
  }

  const settings = await prisma.academicSetting.findUnique({
    where: {
      institutionId_schoolYear: {
        institutionId: instId,
        schoolYear: year
      }
    }
  });

  if (!settings) {
    return {
      institutionId: instId,
      schoolYear: year,
      ...DEFAULT_ACADEMIC_SETTINGS
    };
  }

  return {
    ...settings,
    bimestersCount: toSafeNumber(settings.bimestersCount, DEFAULT_ACADEMIC_SETTINGS.bimestersCount),
    pointsPerPeriod: toSafeNumber(settings.pointsPerPeriod, DEFAULT_ACADEMIC_SETTINGS.pointsPerPeriod),
    minAverage: toSafeNumber(settings.minAverage, DEFAULT_ACADEMIC_SETTINGS.minAverage),
    minAttendance: toSafeNumber(settings.minAttendance, DEFAULT_ACADEMIC_SETTINGS.minAttendance)
  };
};

/**
 * Valida a existência do período acadêmico na instituição e bloqueia alterações caso esteja fechado.
 *
 * @param {number} periodId
 * @param {number} institutionId
 * @returns {Promise<Object>} Período acadêmico validado
 */
const checkPeriodClosed = async (periodId, institutionId) => {
  const pId = parseInt(periodId, 10);
  const instId = parseInt(institutionId, 10);

  if (!Number.isInteger(pId) || pId <= 0 || !Number.isInteger(instId) || instId <= 0) {
    throw new AppError('Período acadêmico ou instituição inválida.', 400);
  }

  const period = await prisma.academicPeriod.findFirst({
    where: { id: pId, institutionId: instId }
  });

  if (!period) {
    throw new AppError('Período acadêmico não encontrado.', 404);
  }

  if (period.isClosed) {
    throw new AppError('Edição não permitida: este bimestre já foi fechado.', 403);
  }

  return period;
};

module.exports = {
  DEFAULT_ACADEMIC_SETTINGS,
  roundNumber,
  toSafeNumber,
  calculateAverage,
  calculateRecovery,
  calculateAttendance,
  summarizeAttendances,
  calculateSubjectGrades,
  isEligibleForRecovery,
  evaluateAcademicStatus,
  getAcademicSettings,
  checkPeriodClosed
};