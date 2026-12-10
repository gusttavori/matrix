const teacherService = require('../services/teacherService');

const getAll = async (institutionId) => {
  return teacherService.getAll(institutionId);
};

const getById = async (institutionId, id) => {
  return teacherService.getById(institutionId, id);
};

const create = async (institutionId, data) => {
  return teacherService.create(institutionId, data);
};

const update = async (institutionId, id, data) => {
  return teacherService.update(institutionId, id, data);
};

const remove = async (institutionId, id) => {
  return teacherService.remove(institutionId, id);
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove
};