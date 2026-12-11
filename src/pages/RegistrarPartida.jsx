import { useState, useEffect } from 'react';
import apiService from '../services/api.js';
import './RegistrarPartida.css';
import { paraAAAAMMDD, formatarDataBR, intervaloDoDia, dataComHoraAtual } from '../utils/datas.js';

// Valor da opção "Outra facção…": abre o campo para cadastrar uma facção fan-made
export const OUTRA_FACCAO = '__outra__';

const resultadoVazio = () => ({ playerId: '', faction: '', points: 0, won: false, novaFaccao: '', erroFaccao: null, cadastrando: false });
const normalizarFaccao = (nome) => String(nome).trim().toLowerCase();

export default function RegistrarPartida() {
    // Jogadores cadastrados no backend (cadastrados ao organizar mesas)
    const [jogadores, setJogadores] = useState([]);
    // Facções aceitas pelo backend (oficiais + fan-made), a mesma lista que ele usa para validar a partida.
    // Não há lista fixa de reserva: se ela não carregar, a partida não pode ser registrada.
    const [faccoes, setFaccoes] = useState([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState(null);

    useEffect(() => {
        const buscarDados = async () => {
            try {
                setCarregando(true);
                setErro(null);
                const [listaJogadores, listaFaccoes] = await Promise.all([
                    apiService.listarJogadores().catch(error => {
                        throw new Error(`Erro ao carregar jogadores: ${error.message}`);
                    }),
                    apiService.listarFaccoesOficiais().catch(error => {
                        throw new Error(`Erro ao carregar facções: ${error.message}`);
                    })
                ]);
                setJogadores(listaJogadores);
                setFaccoes(listaFaccoes);
            } catch (error) {
                setErro(error.message);
                console.error(error);
            } finally {
                setCarregando(false);
            }
        };

        buscarDados();
    }, []);

    // Dia da partida (AAAA-MM-DD) e o número dela entre as partidas desse dia
    const [dataPartida, setDataPartida] = useState(() => paraAAAAMMDD(new Date()));
    const [numeroPartida, setNumeroPartida] = useState(null);
    const [partidasSalvas, setPartidasSalvas] = useState(0);

    useEffect(() => {
        if (!dataPartida) return;
        let cancelado = false;

        const buscarNumero = async () => {
            try {
                const { inicio, fim } = intervaloDoDia(dataPartida);
                const partidasDoDia = await apiService.listarPartidas(inicio, fim);
                if (!cancelado) setNumeroPartida(partidasDoDia.length + 1);
            } catch (error) {
                if (!cancelado) setNumeroPartida(null);
                console.error(error);
            }
        };

        buscarNumero();
        // Evita que a resposta de uma data antiga sobrescreva a da data atual
        return () => { cancelado = true; };
    }, [dataPartida, partidasSalvas]);

    // Estado que guarda a lista de resultados preenchidos na tela
    const [resultados, setResultados] = useState(() => [resultadoVazio()]);

    // Função para adicionar um novo formulário de jogador na tela
    const adicionarJogador = () => {
        setResultados([...resultados, resultadoVazio()]);
    };

    // Função para atualizar campos de um jogador
    const atualizarResultado = (index, mudancas) => {
        setResultados(atuais => atuais.map((r, i) => (i === index ? { ...r, ...mudancas } : r)));
    };

    const atualizarCampo = (index, campo, valor) => atualizarResultado(index, { [campo]: valor });

    // Recarrega a lista do backend; se falhar, acrescenta o nome à lista atual
    const recarregarFaccoes = async (nomeEsperado) => {
        try {
            const lista = await apiService.listarFaccoesOficiais();
            setFaccoes(lista);
            return lista;
        } catch (error) {
            console.error(error);
            const lista = faccoes.includes(nomeEsperado) ? faccoes : [...faccoes, nomeEsperado];
            setFaccoes(lista);
            return lista;
        }
    };

    // "Outra facção…": cadastra a facção digitada e já a seleciona para o jogador
    const cadastrarFaccao = async (index) => {
        const nome = resultados[index].novaFaccao.trim();
        if (!nome) {
            atualizarResultado(index, { erroFaccao: 'Digite o nome da facção' });
            return;
        }

        atualizarResultado(index, { cadastrando: true, erroFaccao: null });
        try {
            const { name } = await apiService.cadastrarFaccao(nome);
            await recarregarFaccoes(name);
            atualizarResultado(index, { faction: name, novaFaccao: '', cadastrando: false });
        } catch (error) {
            if (error.status === 409) {
                // Já existe (talvez com outra grafia): seleciona a que está no catálogo
                const lista = await recarregarFaccoes(nome);
                const existente = lista.find(f => normalizarFaccao(f) === normalizarFaccao(nome));
                if (existente) {
                    atualizarResultado(index, { faction: existente, novaFaccao: '', cadastrando: false });
                    return;
                }
            }
            atualizarResultado(index, { erroFaccao: error.message, cadastrando: false });
        }
    };

    // Função para remover um jogador da lista
    const removerJogador = (index) => {
        const novosResultados = resultados.filter((_, i) => i !== index);
        setResultados(novosResultados);
    };

    // Função que envia o JSON para o Spring Boot
    const salvarPartida = async (e) => {
        e.preventDefault(); // Evita que a página recarregue

        if (resultados.some(r => r.faction === OUTRA_FACCAO)) {
            alert('⚠️ Cadastre a nova facção ou escolha uma da lista antes de salvar.');
            return;
        }

        // Formata os dados para garantir que os tipos estejam corretos para o Kotlin
        const payload = {
            dateTime: dataComHoraAtual(dataPartida).toISOString(),
            results: resultados.map(r => ({
                playerId: parseInt(r.playerId),
                faction: String(r.faction),
                points: parseInt(r.points),
                won: Boolean(r.won)
            }))
        };

        try {
            await apiService.registrarPartida(payload);
            alert('🏆 Partida registrada com sucesso!');
            // Reseta o formulário após o sucesso e avança a numeração do dia
            setResultados([resultadoVazio()]);
            setPartidasSalvas(n => n + 1);
        } catch (error) {
            alert(`⚠️ Falha ao registrar partida: ${error.message}`);
            console.error(error);
        }
    };

    if (carregando) {
        return <div className="cartao-partida">⏳ Carregando jogadores e facções...</div>;
    }

    if (erro) {
        return <div className="cartao-partida"><div className="erro-mensagem">⚠️ {erro}</div></div>;
    }

    if (jogadores.length === 0) {
        return <div className="cartao-partida">Nenhum jogador cadastrado ainda. Organize uma mesa para cadastrar os jogadores.</div>;
    }

    return (
        <div className="cartao-partida">
            <h2>
                {numeroPartida && dataPartida ? `Partida ${numeroPartida}` : 'Partida'}
                {dataPartida && ` · ${formatarDataBR(dataPartida)}`}
            </h2>

            <form onSubmit={salvarPartida}>
                <div className="campo-data">
                    <label htmlFor="data-partida">Data da partida:</label>
                    <input
                        id="data-partida"
                        type="date"
                        required
                        max={paraAAAAMMDD(new Date())}
                        value={dataPartida}
                        onChange={(e) => setDataPartida(e.target.value)}
                    />
                </div>

                {resultados.map((resultado, index) => (
                    <div key={index} className="resultado-jogador">
                        <h3>Jogador {index + 1}</h3>

                        <div className="linha-selects">
                            <select
                                required
                                aria-label={`Jogador ${index + 1}`}
                                value={resultado.playerId}
                                onChange={(e) => atualizarCampo(index, 'playerId', e.target.value)}
                            >
                                <option value="">Selecione o Jogador</option>
                                {/* Quem já foi escolhido em outra linha fica desabilitado: o backend recusa jogador repetido */}
                                {jogadores.map(j => (
                                    <option
                                        key={j.id}
                                        value={j.id}
                                        disabled={resultados.some((r, i) => i !== index && String(r.playerId) === String(j.id))}
                                    >
                                        {j.name}
                                    </option>
                                ))}
                            </select>

                            <select
                                required
                                aria-label={`Facção do jogador ${index + 1}`}
                                value={resultado.faction}
                                onChange={(e) => atualizarResultado(index, { faction: e.target.value, erroFaccao: null })}
                            >
                                <option value="">Selecione a Facção</option>
                                {faccoes.map(f => (
                                    <option key={f} value={f}>{f}</option>
                                ))}
                                <option value={OUTRA_FACCAO}>Outra facção…</option>
                            </select>
                        </div>

                        {resultado.faction === OUTRA_FACCAO && (
                            <div className="nova-faccao">
                                <input
                                    type="text"
                                    aria-label={`Nova facção do jogador ${index + 1}`}
                                    placeholder="Nome da facção (ex.: uma fan-made)"
                                    maxLength={60}
                                    value={resultado.novaFaccao}
                                    onChange={(e) => atualizarResultado(index, { novaFaccao: e.target.value, erroFaccao: null })}
                                    onKeyDown={(e) => {
                                        // Enter cadastra a facção em vez de enviar a partida
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            cadastrarFaccao(index);
                                        }
                                    }}
                                />
                                <button
                                    type="button"
                                    className="btn-cadastrar-faccao"
                                    disabled={resultado.cadastrando}
                                    onClick={() => cadastrarFaccao(index)}
                                >
                                    {resultado.cadastrando ? 'Cadastrando…' : 'Cadastrar facção'}
                                </button>
                                {resultado.erroFaccao && (
                                    <div className="erro-mensagem" role="alert">⚠️ {resultado.erroFaccao}</div>
                                )}
                            </div>
                        )}

                        <div className="linha-pontuacao">
                            <label>
                                Pontos:
                                <input
                                    type="number"
                                    required
                                    min="0"
                                    max="30"
                                    value={resultado.points}
                                    onChange={(e) => atualizarCampo(index, 'points', e.target.value)}
                                />
                            </label>

                            <label className="campo-vencedor">
                                <input
                                    type="checkbox"
                                    checked={resultado.won}
                                    onChange={(e) => atualizarCampo(index, 'won', e.target.checked)}
                                />
                                Vencedor?
                            </label>

                            {resultados.length > 1 && (
                                <button type="button" className="btn-remover" onClick={() => removerJogador(index)}>
                                    Remover
                                </button>
                            )}
                        </div>
                    </div>
                ))}

                <div className="acoes-partida">
                    <button type="button" className="btn-adicionar" onClick={adicionarJogador}>
                        + Adicionar Jogador
                    </button>

                    <button type="submit" className="btn-salvar">
                        Salvar Partida
                    </button>
                </div>
            </form>
        </div>
    );
}