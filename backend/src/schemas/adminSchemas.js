const { z } = require('zod');

// --- Classes ---
const createClassSchema = z.object({
  name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres'),
  grade: z.string().min(2, 'Série deve ter no mínimo 2 caracteres'),
  shift: z.enum(['Manhã', 'Tarde', 'Noite', 'Integral']),
  schoolYear: z.number().int().min(2000).max(2100)
});

const updateClassSchema = createClassSchema.partial().extend({
  active: z.boolean().optional()
});

// --- Subjects ---
const createSubjectSchema = z.object({
  name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres'),
  grade: z.string().min(2, 'Série deve ter no mínimo 2 caracteres')
});

const updateSubjectSchema = createSubjectSchema.partial().extend({
  active: z.boolean().optional()
});

// --- Teachers ---
const createTeacherSchema = z.object({
  name: z.string().min(3, 'Nome deve ter no mínimo 3 caracteres'),
  email: z.string().email('E-mail inválido'),
  identification: z.string().optional()
});

const updateTeacherSchema = z.object({
  name: z.string().min(3).optional(),
  identification: z.string().optional(),
  active: z.boolean().optional()
});

// --- Students ---
const optionalDateTransform = z
  .union([z.string(), z.date(), z.null(), z.undefined()])
  .transform((val) => {
    if (!val || val === '') return null;
    const d = val instanceof Date ? val : new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  });

const optionalIntTransform = z.preprocess((val) => {
  if (val === '' || val === null || val === undefined) return null;
  const parsed = Number(val);
  return Number.isNaN(parsed) ? val : parsed;
}, z.number().int().positive('Turma inválida').nullable().optional());

const createStudentSchema = z.object({
  name: z.string().min(3, 'Nome deve ter no mínimo 3 caracteres'),
  email: z
    .string()
    .email('E-mail inválido')
    .optional()
    .or(z.literal(''))
    .nullable(),
  enrollment: z.string().min(1, 'Matrícula é obrigatória'),
  cpf: z.string().max(14, 'CPF inválido').optional().or(z.literal('')).nullable(),
  motherName: z
    .string()
    .min(3, 'Nome da mãe deve ter no mínimo 3 caracteres')
    .optional()
    .or(z.literal(''))
    .nullable(),
  birthDate: optionalDateTransform.optional(),
  classId: optionalIntTransform,
  shift: z.enum(['Manhã', 'Tarde', 'Noite', 'Integral', 'MATUTINO', 'VESPERTINO', 'NOTURNO', 'INTEGRAL']).optional()
});

const updateStudentSchema = z.object({
  name: z.string().min(3).optional(),
  enrollment: z.string().min(1).optional(),
  cpf: z.string().max(14, 'CPF inválido').optional().or(z.literal('')).nullable(),
  motherName: z
    .string()
    .min(3, 'Nome da mãe deve ter no mínimo 3 caracteres')
    .optional()
    .or(z.literal(''))
    .nullable(),
  birthDate: optionalDateTransform.optional(),
  classId: optionalIntTransform,
  shift: z.enum(['Manhã', 'Tarde', 'Noite', 'Integral', 'MATUTINO', 'VESPERTINO', 'NOTURNO', 'INTEGRAL']).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'TRANSFERRED']).optional()
});

module.exports = {
  createClassSchema,
  updateClassSchema,
  createSubjectSchema,
  updateSubjectSchema,
  createTeacherSchema,
  updateTeacherSchema,
  createStudentSchema,
  updateStudentSchema
};