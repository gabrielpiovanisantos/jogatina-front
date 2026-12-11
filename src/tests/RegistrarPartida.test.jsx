import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RegistrarPartida from '../pages/RegistrarPartida.jsx';
import apiService from '../services/api.js';
import { paraAAAAMMDD, formatarDataBR } from '../utils/datas.js';

// Mock do serviço de API
vi.mock('../services/api.js', () => ({
  default: {
    listarJogadores: vi.fn(),
    listarFaccoesOficiais: vi.fn(),
    cadastrarFaccao: vi.fn(),
    registrarPartida: vi.fn(),
    listarPartidas: vi.fn()
  }
}));

// Mesmo conteúdo de GET /api/factions
const FACCOES_OFICIAIS = [
  'Marqueses',
  'Dinastia das Rapinas',
  'Aliança da Floresta',
  'Malandro',
  'Lagartos Cultistas',
  'Companhia Ribeirinha',
  'Ducado Subterrâneo',
  'Conspiração Corvídea',
  'Senhor das Centenas',
  'Guardiões de Ferro',
  'Diáspora Nenúfar',
  'Conselho Crepuscular',
  'Patifes'
];

const JOGADORES = [
  { id: 11, name: 'Ana' },
  { id: 22, name: 'Bruno' },
  { id: 33, name: 'Carla' }
];

describe('RegistrarPartida component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    apiService.listarPartidas.mockResolvedValue([]);
    apiService.listarFaccoesOficiais.mockResolvedValue(FACCOES_OFICIAIS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given backend players when rendering then lists them in the player select', async () => {
    apiService.listarJogadores.mockResolvedValue(JOGADORES);

    render(<RegistrarPartida />);

    const select = await screen.findByLabelText('Jogador 1');
    const nomes = Array.from(select.options).map(o => o.textContent);
    expect(nomes).toEqual(['Selecione o Jogador', 'Ana', 'Bruno', 'Carla']);
  });

  it('given the official factions from the backend when rendering then lists them in the faction select in that order', async () => {
    apiService.listarJogadores.mockResolvedValue(JOGADORES);

    render(<RegistrarPartida />);

    await screen.findByLabelText('Jogador 1');
    expect(apiService.listarFaccoesOficiais).toHaveBeenCalledTimes(1);
    const select = screen.getByDisplayValue('Selecione a Facção');
    const nomes = Array.from(select.options).map(o => o.textContent);
    expect(nomes).toEqual(['Selecione a Facção', ...FACCOES_OFICIAIS, 'Outra facção…']);
  });

  it('given a different official list when rendering then shows exactly what the backend sent', async () => {
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.listarFaccoesOficiais.mockResolvedValue(['Malandro', 'Marqueses']);

    render(<RegistrarPartida />);

    await screen.findByLabelText('Jogador 1');
    const nomes = Array.from(screen.getByDisplayValue('Selecione a Facção').options).map(o => o.textContent);
    expect(nomes).toEqual(['Selecione a Facção', 'Malandro', 'Marqueses', 'Outra facção…']);
  });

  it('given a pending factions request when rendering then shows the loading message', async () => {
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.listarFaccoesOficiais.mockImplementation(() => new Promise(() => {}));

    render(<RegistrarPartida />);

    expect(await screen.findByText(/⏳ Carregando jogadores e facções/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Jogador 1')).not.toBeInTheDocument();
  });

  it('given a failed request when loading factions then shows the error and no form', async () => {
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.listarFaccoesOficiais.mockRejectedValue(new Error('Erro 500 ao listar as facções oficiais'));

    render(<RegistrarPartida />);

    expect(await screen.findByText(/⚠️ Erro ao carregar facções: Erro 500/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salvar Partida/i })).not.toBeInTheDocument();
  });

  it('given the backend rejects an invalid faction with 400 when saving then alerts the message and keeps the form', async () => {
    const user = userEvent.setup();
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    // A lista na tela pode estar desatualizada em relação à do backend
    apiService.listarFaccoesOficiais.mockResolvedValue(['Stark', ...FACCOES_OFICIAIS]);
    apiService.registrarPartida.mockRejectedValue(new Error('Facção inválida: Stark'));

    render(<RegistrarPartida />);

    await user.selectOptions(await screen.findByLabelText('Jogador 1'), 'Ana');
    await user.selectOptions(screen.getByDisplayValue('Selecione a Facção'), 'Stark');
    await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));

    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('⚠️ Falha ao registrar partida: Facção inválida: Stark'));
    expect(screen.getByLabelText('Jogador 1')).toHaveDisplayValue('Ana');
    expect(screen.getByDisplayValue('Stark')).toBeInTheDocument();
  });

  it('given a selected player when saving the game then sends the real player id', async () => {
    const user = userEvent.setup();
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.registrarPartida.mockResolvedValue({ success: true });

    render(<RegistrarPartida />);

    await user.selectOptions(await screen.findByLabelText('Jogador 1'), 'Bruno');
    await user.selectOptions(screen.getByDisplayValue('Selecione a Facção'), 'Malandro');
    await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));

    await waitFor(() => expect(apiService.registrarPartida).toHaveBeenCalledTimes(1));
    expect(apiService.registrarPartida.mock.calls[0][0].results).toEqual([
      { playerId: 22, faction: 'Malandro', points: 0, won: false }
    ]);
  });

  it('given two games today when rendering then titles the form as the third game of today', async () => {
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.listarPartidas.mockResolvedValue([
      { id: 7, dateTime: '2026-10-19T15:00:00Z' },
      { id: 8, dateTime: '2026-10-19T18:00:00Z' }
    ]);
    const hoje = new Date();

    render(<RegistrarPartida />);

    const hojeBR = formatarDataBR(paraAAAAMMDD(hoje));
    expect(await screen.findByRole('heading', { name: `Partida 3 · ${hojeBR}` })).toBeInTheDocument();
    const [inicio, fim] = apiService.listarPartidas.mock.calls[0];
    expect(inicio).toEqual(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()));
    expect(fim).toEqual(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1));
  });

  it('given another date when changing it then renumbers for that day and saves the game on it', async () => {
    const user = userEvent.setup();
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.registrarPartida.mockResolvedValue({ success: true });

    render(<RegistrarPartida />);

    apiService.listarPartidas.mockResolvedValue([{ id: 3, dateTime: '2026-10-01T22:00:00Z' }]);
    fireEvent.change(await screen.findByLabelText('Data da partida:'), { target: { value: '2026-10-01' } });

    expect(await screen.findByRole('heading', { name: 'Partida 2 · 01/10/2026' })).toBeInTheDocument();
    expect(apiService.listarPartidas).toHaveBeenLastCalledWith(new Date(2026, 9, 1), new Date(2026, 9, 2));

    await user.selectOptions(screen.getByLabelText('Jogador 1'), 'Ana');
    await user.selectOptions(screen.getByDisplayValue('Selecione a Facção'), 'Malandro');
    await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));

    await waitFor(() => expect(apiService.registrarPartida).toHaveBeenCalledTimes(1));
    expect(paraAAAAMMDD(new Date(apiService.registrarPartida.mock.calls[0][0].dateTime))).toBe('2026-10-01');
  });

  it('given the date field when rendering then limits it to today in the user time zone', async () => {
    apiService.listarJogadores.mockResolvedValue(JOGADORES);

    render(<RegistrarPartida />);

    const campo = await screen.findByLabelText('Data da partida:');
    expect(campo).toHaveAttribute('max', paraAAAAMMDD(new Date()));
    expect(campo).toHaveValue(paraAAAAMMDD(new Date()));
  });

  it('given today as the date when saving then sends today with the current time', async () => {
    const user = userEvent.setup();
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.registrarPartida.mockResolvedValue({ success: true });

    render(<RegistrarPartida />);

    await user.selectOptions(await screen.findByLabelText('Jogador 1'), 'Ana');
    await user.selectOptions(screen.getByDisplayValue('Selecione a Facção'), 'Malandro');
    const antes = Date.now();
    await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));

    await waitFor(() => expect(apiService.registrarPartida).toHaveBeenCalledTimes(1));
    const enviada = new Date(apiService.registrarPartida.mock.calls[0][0].dateTime);
    expect(paraAAAAMMDD(enviada)).toBe(paraAAAAMMDD(new Date()));
    // dataComHoraAtual descarta os milissegundos
    expect(enviada.getTime()).toBeGreaterThanOrEqual(Math.floor(antes / 1000) * 1000);
    expect(enviada.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('given the backend rejects a future date with 400 when saving then alerts the message and keeps the form', async () => {
    const user = userEvent.setup();
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.registrarPartida.mockRejectedValue(new Error('Data da partida não pode estar no futuro'));

    render(<RegistrarPartida />);

    await user.selectOptions(await screen.findByLabelText('Jogador 1'), 'Ana');
    await user.selectOptions(screen.getByDisplayValue('Selecione a Facção'), 'Malandro');
    await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));

    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('⚠️ Falha ao registrar partida: Data da partida não pode estar no futuro'));
    expect(screen.getByLabelText('Data da partida:')).toHaveValue(paraAAAAMMDD(new Date()));
    expect(screen.getByLabelText('Jogador 1')).toHaveDisplayValue('Ana');
    expect(screen.getByDisplayValue('Malandro')).toBeInTheDocument();
  });

  it('given a saved game when saving succeeds then advances to the next game of the day', async () => {
    const user = userEvent.setup();
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.registrarPartida.mockResolvedValue({ success: true });

    render(<RegistrarPartida />);

    expect(await screen.findByRole('heading', { name: /^Partida 1 · / })).toBeInTheDocument();

    apiService.listarPartidas.mockResolvedValue([{ id: 1, dateTime: new Date().toISOString() }]);
    await user.selectOptions(screen.getByLabelText('Jogador 1'), 'Ana');
    await user.selectOptions(screen.getByDisplayValue('Selecione a Facção'), 'Malandro');
    await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));

    expect(await screen.findByRole('heading', { name: /^Partida 2 · / })).toBeInTheDocument();
  });

  it('given the games request fails when rendering then still shows the date without a number', async () => {
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.listarPartidas.mockRejectedValue(new Error('Falha de rede'));

    render(<RegistrarPartida />);

    await screen.findByLabelText('Jogador 1');
    await waitFor(() => expect(apiService.listarPartidas).toHaveBeenCalled());
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(`Partida · ${formatarDataBR(paraAAAAMMDD(new Date()))}`);
  });

  it.each([
    'Facção não pode ser vazia',
    'Pontuação não pode ser negativa',
    'Jogador repetido na mesma partida',
    'A partida precisa ter pelo menos um resultado'
  ])('given the backend rejects with "%s" when saving then alerts that message', async (mensagem) => {
    const user = userEvent.setup();
    apiService.listarJogadores.mockResolvedValue(JOGADORES);
    apiService.registrarPartida.mockRejectedValue(new Error(mensagem));

    render(<RegistrarPartida />);

    await user.selectOptions(await screen.findByLabelText('Jogador 1'), 'Ana');
    await user.selectOptions(screen.getByDisplayValue('Selecione a Facção'), 'Malandro');
    await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));

    await waitFor(() => expect(window.alert).toHaveBeenCalledWith(`⚠️ Falha ao registrar partida: ${mensagem}`));
    // O formulário não é limpo: o usuário corrige e tenta de novo
    expect(screen.getByLabelText('Jogador 1')).toHaveDisplayValue('Ana');
  });

  it('given a player chosen in one row when adding another row then disables that player there', async () => {
    const user = userEvent.setup();
    apiService.listarJogadores.mockResolvedValue(JOGADORES);

    render(<RegistrarPartida />);

    await user.selectOptions(await screen.findByLabelText('Jogador 1'), 'Ana');
    await user.click(screen.getByRole('button', { name: /Adicionar Jogador/i }));

    const segunda = screen.getByLabelText('Jogador 2');
    const ana = Array.from(segunda.options).find(o => o.textContent === 'Ana');
    const bruno = Array.from(segunda.options).find(o => o.textContent === 'Bruno');
    expect(ana.disabled).toBe(true);
    expect(bruno.disabled).toBe(false);
  });

  it('given no players when rendering then asks to organize a table first', async () => {
    apiService.listarJogadores.mockResolvedValue([]);

    render(<RegistrarPartida />);

    expect(await screen.findByText(/Nenhum jogador cadastrado ainda/i)).toBeInTheDocument();
  });

  it('given a failed request when loading players then shows the error message', async () => {
    apiService.listarJogadores.mockRejectedValue(new Error('Falha de rede'));

    render(<RegistrarPartida />);

    expect(await screen.findByText(/Erro ao carregar jogadores: Falha de rede/i)).toBeInTheDocument();
  });
  describe('Outra facção', () => {
    const escolherOutraFaccao = async (user) => {
      await user.selectOptions(await screen.findByLabelText('Facção do jogador 1'), 'Outra facção…');
      return screen.getByLabelText('Nova facção do jogador 1');
    };

    beforeEach(() => {
      apiService.listarJogadores.mockResolvedValue(JOGADORES);
    });

    it('when choosing "Outra facção…" then shows the field to register a new faction', async () => {
      const user = userEvent.setup();
      render(<RegistrarPartida />);

      const campo = await escolherOutraFaccao(user);

      expect(campo).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cadastrar facção' })).toBeInTheDocument();
    });

    it('given a new fan-made name when registering it then reloads the list, selects it and saves the game with it', async () => {
      // Given
      const user = userEvent.setup();
      apiService.cadastrarFaccao.mockResolvedValue({ name: 'Ordem dos Morcegos' });
      apiService.registrarPartida.mockResolvedValue({ success: true });
      render(<RegistrarPartida />);
      await user.selectOptions(await screen.findByLabelText('Jogador 1'), 'Ana');
      const campo = await escolherOutraFaccao(user);
      await user.type(campo, '  Ordem dos Morcegos ');
      apiService.listarFaccoesOficiais.mockResolvedValue([...FACCOES_OFICIAIS, 'Ordem dos Morcegos']);

      // When
      await user.click(screen.getByRole('button', { name: 'Cadastrar facção' }));

      // Then
      await waitFor(() => expect(screen.getByLabelText('Facção do jogador 1')).toHaveDisplayValue('Ordem dos Morcegos'));
      expect(apiService.cadastrarFaccao).toHaveBeenCalledWith('Ordem dos Morcegos');
      expect(screen.queryByLabelText('Nova facção do jogador 1')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));
      await waitFor(() => expect(apiService.registrarPartida).toHaveBeenCalledTimes(1));
      expect(apiService.registrarPartida.mock.calls[0][0].results[0].faction).toBe('Ordem dos Morcegos');
    });

    it('given a name that already exists with another spelling when registering it then selects the existing faction', async () => {
      // Given
      const user = userEvent.setup();
      apiService.cadastrarFaccao.mockRejectedValue(Object.assign(new Error('Facção já existe: Patifes'), { status: 409 }));
      render(<RegistrarPartida />);
      await user.type(await escolherOutraFaccao(user), 'patifes');

      // When
      await user.click(screen.getByRole('button', { name: 'Cadastrar facção' }));

      // Then
      await waitFor(() => expect(screen.getByLabelText('Facção do jogador 1')).toHaveDisplayValue('Patifes'));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('given the backend rejects the name when registering it then shows the message and keeps the field', async () => {
      // Given
      const user = userEvent.setup();
      apiService.cadastrarFaccao.mockRejectedValue(
        Object.assign(new Error('Nome da facção pode ter no máximo 60 caracteres'), { status: 400 })
      );
      render(<RegistrarPartida />);
      await user.type(await escolherOutraFaccao(user), 'Confraria dos Texugos');

      // When
      await user.click(screen.getByRole('button', { name: 'Cadastrar facção' }));

      // Then
      expect(await screen.findByRole('alert')).toHaveTextContent('Nome da facção pode ter no máximo 60 caracteres');
      expect(screen.getByLabelText('Nova facção do jogador 1')).toHaveValue('Confraria dos Texugos');
    });

    it('given an empty name when registering it then asks for the name without calling the backend', async () => {
      // Given
      const user = userEvent.setup();
      render(<RegistrarPartida />);
      await user.type(await escolherOutraFaccao(user), '   ');

      // When
      await user.click(screen.getByRole('button', { name: 'Cadastrar facção' }));

      // Then
      expect(await screen.findByRole('alert')).toHaveTextContent('Digite o nome da facção');
      expect(apiService.cadastrarFaccao).not.toHaveBeenCalled();
    });

    it('given a typed name when pressing Enter then registers the faction instead of saving the game', async () => {
      // Given
      const user = userEvent.setup();
      apiService.cadastrarFaccao.mockResolvedValue({ name: 'Ordem dos Morcegos' });
      apiService.listarFaccoesOficiais.mockResolvedValue([...FACCOES_OFICIAIS, 'Ordem dos Morcegos']);
      render(<RegistrarPartida />);
      const campo = await escolherOutraFaccao(user);

      // When
      await user.type(campo, 'Ordem dos Morcegos{Enter}');

      // Then
      await waitFor(() => expect(apiService.cadastrarFaccao).toHaveBeenCalledWith('Ordem dos Morcegos'));
      expect(apiService.registrarPartida).not.toHaveBeenCalled();
    });

    it('given "Outra facção…" still selected when saving then alerts and does not send the game', async () => {
      // Given
      const user = userEvent.setup();
      render(<RegistrarPartida />);
      await user.selectOptions(await screen.findByLabelText('Jogador 1'), 'Ana');
      await escolherOutraFaccao(user);

      // When
      await user.click(screen.getByRole('button', { name: /Salvar Partida/i }));

      // Then
      expect(window.alert).toHaveBeenCalledWith('⚠️ Cadastre a nova facção ou escolha uma da lista antes de salvar.');
      expect(apiService.registrarPartida).not.toHaveBeenCalled();
    });
  });
});
