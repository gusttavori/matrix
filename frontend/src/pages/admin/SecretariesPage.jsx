import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Input from '../../components/Input';
import Loading from '../../components/Loading';
import { Plus, Edit, Trash2, ArrowLeft, ShieldCheck, UserPlus } from 'lucide-react';

export default function SecretariesPage() {
  const { success, error } = useToast();
  const [secretaries, setSecretaries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const initialForm = { name: '', email: '', password: '', active: true };
  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    loadSecretaries();
  }, []);

  const loadSecretaries = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/secretaries');
      setSecretaries(res.data.data);
    } catch (err) {
      error('Erro ao carregar lista da secretaria.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/api/secretaries/${editingId}`, form);
        success('Perfil atualizado com sucesso!');
      } else {
        await api.post('/api/secretaries', form);
        success('Secretário(a) cadastrado(a) com sucesso!');
      }
      setForm(initialForm);
      setShowForm(false);
      setEditingId(null);
      loadSecretaries();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao salvar perfil.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (sec) => {
    setForm({ name: sec.name, email: sec.email, password: '', active: sec.active });
    setEditingId(sec.id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Tem certeza que deseja remover este acesso?')) return;
    try {
      await api.delete(`/api/secretaries/${id}`);
      success('Perfil removido!');
      loadSecretaries();
    } catch (err) {
      error('Erro ao remover perfil.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {!showForm ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ShieldCheck size={28} color="var(--primary-600)" />
                Equipe da Secretaria
              </h2>
              <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                Gerencie os perfis com acesso administrativo à instituição.
              </p>
            </div>
            <Button icon={Plus} onClick={() => { setForm(initialForm); setShowForm(true); setEditingId(null); }}>
              Novo Acesso
            </Button>
          </div>

          <Card>
            {loading ? (
              <Loading text="Carregando perfis..." />
            ) : secretaries.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-secondary)' }}>
                <UserPlus size={48} style={{ margin: '0 auto 1rem', opacity: 0.3 }} />
                <p style={{ fontSize: '1.1rem' }}>Nenhum perfil de secretaria cadastrado.</p>
                <p>Clique em "Novo Acesso" para adicionar o primeiro membro da equipe.</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="table" style={{ width: '100%' }}>
                  <thead>
                    <tr>
                      <th>Nome</th>
                      <th>Email (Login)</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {secretaries.map(sec => (
                      <tr key={sec.id}>
                        <td style={{ fontWeight: '500' }}>{sec.name}</td>
                        <td style={{ color: 'var(--text-secondary)' }}>{sec.email}</td>
                        <td>
                          <span style={{ 
                            padding: '0.25rem 0.5rem', 
                            borderRadius: '999px', 
                            fontSize: '0.75rem', 
                            fontWeight: 'bold',
                            backgroundColor: sec.active ? 'var(--success-50)' : 'var(--danger-50)',
                            color: sec.active ? 'var(--success-700)' : 'var(--danger-700)'
                          }}>
                            {sec.active ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Button variant="ghost" icon={Edit} onClick={() => handleEdit(sec)} size="sm" />
                          <Button variant="ghost" icon={Trash2} onClick={() => handleDelete(sec.id)} size="sm" style={{ color: 'var(--danger-600)' }} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setShowForm(false)}>
              Voltar
            </Button>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold' }}>
              {editingId ? 'Editar Perfil' : 'Novo Perfil de Secretaria'}
            </h2>
          </div>

          <Card>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '600px' }}>
              
              <Input 
                label="Nome Completo" 
                value={form.name} 
                onChange={e => setForm({...form, name: e.target.value})} 
                required 
              />
              
              <Input 
                label="Email (Login)" 
                type="email"
                value={form.email} 
                onChange={e => setForm({...form, email: e.target.value})} 
                required 
              />
              
              <div style={{ padding: '1rem', backgroundColor: 'var(--gray-50)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-color)' }}>
                <Input 
                  label={editingId ? "Nova Senha (deixe em branco para não alterar)" : "Senha de Acesso"} 
                  type="password"
                  value={form.password} 
                  onChange={e => setForm({...form, password: e.target.value})} 
                  required={!editingId}
                />
                {!editingId && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                    O usuário será forçado a trocar esta senha no primeiro login.
                  </p>
                )}
              </div>

              {editingId && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input 
                    type="checkbox" 
                    id="active" 
                    checked={form.active} 
                    onChange={e => setForm({...form, active: e.target.checked})} 
                    style={{ width: '1.2rem', height: '1.2rem', cursor: 'pointer' }}
                  />
                  <label htmlFor="active" style={{ cursor: 'pointer', fontWeight: '500' }}>Perfil Ativo (Permitir acesso)</label>
                </div>
              )}

              <div style={{ marginTop: '1rem' }}>
                <Button type="submit" disabled={saving} size="lg">
                  {saving ? 'Salvando...' : 'Salvar Perfil'}
                </Button>
              </div>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}