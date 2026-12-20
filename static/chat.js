(() => {
  const API =
    location.protocol === "file:" || location.port === "5500"
      ? "http://localhost:5000"
      : "";
  const widget = document.querySelector(".argo-widget");
  const launcher = document.getElementById("chatBtn");
  const launcherLabel = launcher.getAttribute("aria-label");
  const closeButton = document.getElementById("chatClose");
  const expandButton = document.getElementById("chatExpand");
  const avatarButton = document.getElementById("argoAvatar");
  const avatarSvg = avatarButton.querySelector("svg");
  const olhosAvatar = [
    avatarSvg.querySelector("#argo-v5-eye-left"),
    avatarSvg.querySelector("#argo-v5-eye-right"),
  ];
  const palpebrasAvatar = [
    avatarSvg.querySelector("#argo-v5-eye-left-lid"),
    avatarSvg.querySelector("#argo-v5-eye-right-lid"),
  ];
  const movimentoReduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const avatarReaction = document.getElementById("argoAvatarReaction");
  const panel = document.getElementById("chatBox");
  const authDialog = document.getElementById("auth-dialog");
  const messages = document.getElementById("chatLog");
  const form = document.getElementById("chatForm");
  const input = document.getElementById("chatIn");
  const sendButton = form.querySelector(".argo-send");
  const apresentacaoInicial = messages.querySelector(".argo-message--assistant");
  const sugestoes = widget.querySelector(".argo-suggestions");
  const frasesReacaoAvatar = [
    "Estou por aqui!",
    "Gostou de mim? 😄",
    "O que vamos descobrir hoje?",
    "Estou pronto para ajudar!",
    "Pode clicar, eu não mordo! 😅",
    "É sempre bom receber uma visita 😊",
    "Vamos conhecer o ARGOS?",
    "Chamou? Estou na escuta!",
    "Sou pequeno, mas tenho muito a contar!",
  ];
  const limiteCliquesAvatar = 4;
  const intervaloAjudaInatividade = 300_000;
  const intervaloFimDigitacao = 1_200;
  const mensagemAjudaInatividade = "Precisa de uma mãozinha?";
  const timeFormatter = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  let historico = [];
  let enviando = false;
  let cliquesAvatar = 0;
  let ultimaReacaoAvatar = null;
  let temporizadorReacaoAvatar = null;
  let temporizadorPosicaoBalao = null;
  let temporizadorAjudaInatividade = null;
  let temporizadorFimDigitacao = null;
  let ajudaExibidaNestaAbertura = false;
  let ajudaInatividadeVisivel = false;
  let digitando = false;
  let temporizadorPiscada = null;
  let temporizadoresPiscada = [];
  let quadroPiscada = null;
  let avatarPiscando = false;

  function ocultarReacaoAvatar() {
    window.clearTimeout(temporizadorReacaoAvatar);
    temporizadorReacaoAvatar = null;
    ajudaInatividadeVisivel = false;
    widget.classList.remove("has-avatar-reaction");
    avatarReaction.textContent = "";
  }

  function cancelarAjudaInatividade() {
    window.clearTimeout(temporizadorAjudaInatividade);
    temporizadorAjudaInatividade = null;
  }

  function widgetVisivel() {
    return (
      !document.hidden &&
      widget.classList.contains("is-open") &&
      widget.getClientRects().length > 0 &&
      panel.getClientRects().length > 0
    );
  }

  function agendarAjudaInatividade() {
    cancelarAjudaInatividade();
    if (
      ajudaExibidaNestaAbertura ||
      enviando ||
      digitando ||
      !widgetVisivel()
    ) return;

    temporizadorAjudaInatividade = window.setTimeout(() => {
      temporizadorAjudaInatividade = null;
      if (
        ajudaExibidaNestaAbertura ||
        enviando ||
        digitando ||
        !widgetVisivel()
      ) return;

      ajudaExibidaNestaAbertura = true;
      mostrarFalaAvatar(mensagemAjudaInatividade, true);
    }, intervaloAjudaInatividade);
  }

  function registrarInteracaoWidget() {
    if (ajudaInatividadeVisivel) ocultarReacaoAvatar();
    agendarAjudaInatividade();
  }

  function registrarDigitacao() {
    digitando = true;
    window.clearTimeout(temporizadorFimDigitacao);
    cancelarAjudaInatividade();
    temporizadorFimDigitacao = window.setTimeout(() => {
      temporizadorFimDigitacao = null;
      digitando = false;
      agendarAjudaInatividade();
    }, intervaloFimDigitacao);
  }

  function posicionarBalaoAvatar() {
    if (!widget.classList.contains("has-avatar-reaction")) return;
    // Mede o balão na posição padrão (acima do avatar); se não couber na
    // janela, o CSS o move para baixo do cabeçalho.
    widget.classList.remove("is-avatar-reaction-below");
    const caixa = avatarReaction.getBoundingClientRect();
    const cabeAcima =
      caixa.top >= 8 && caixa.left >= 0 && caixa.right <= window.innerWidth;
    widget.classList.toggle("is-avatar-reaction-below", !cabeAcima);
  }

  function reavaliarBalaoAvatar() {
    window.clearTimeout(temporizadorPosicaoBalao);
    temporizadorPosicaoBalao = window.setTimeout(posicionarBalaoAvatar, 260);
  }

  function mostrarFalaAvatar(frase, ajudaInatividade = false) {
    ajudaInatividadeVisivel = ajudaInatividade;
    avatarReaction.textContent = frase;
    widget.classList.add("has-avatar-reaction");
    posicionarBalaoAvatar();
    window.clearTimeout(temporizadorReacaoAvatar);
    temporizadorReacaoAvatar = window.setTimeout(ocultarReacaoAvatar, 3200);
  }

  function mostrarReacaoAvatar() {
    const opcoes = frasesReacaoAvatar.filter(
      (frase) => frase !== ultimaReacaoAvatar,
    );
    const frase = opcoes[Math.floor(Math.random() * opcoes.length)];
    ultimaReacaoAvatar = frase;
    mostrarFalaAvatar(frase);
  }

  function atualizarNotificacao(pendente) {
    launcher.classList.toggle("has-notification", pendente);
    launcher.setAttribute(
      "aria-label",
      pendente
        ? `${launcherLabel}, mensagem não visualizada`
        : launcherLabel,
    );
  }

  function atualizarHorario(elemento) {
    const agora = new Date();
    elemento.dateTime = agora.toISOString();
    elemento.textContent = timeFormatter.format(agora);
  }

  function ajustarCampo() {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
    input.style.overflowY = input.scrollHeight > 120 ? "auto" : "hidden";
    sendButton.disabled = input.value.trim().length === 0 || enviando;
  }

  function animarAvatar(origem) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    avatarButton.classList.remove("is-reacting", "is-reacting-on-open");
    void avatarButton.offsetWidth;
    avatarButton.classList.add(
      origem === "abertura" ? "is-reacting-on-open" : "is-reacting",
    );
  }

  function restaurarOlhosAvatar() {
    olhosAvatar.forEach((olho) => olho.style.removeProperty("opacity"));
    palpebrasAvatar.forEach((palpebra) => {
      palpebra.style.removeProperty("opacity");
      palpebra.style.display = "none";
      palpebra.style.visibility = "hidden";
    });
    avatarPiscando = false;
  }

  function pararPiscadasAvatar() {
    window.clearTimeout(temporizadorPiscada);
    temporizadorPiscada = null;
    temporizadoresPiscada.forEach((temporizador) => window.clearTimeout(temporizador));
    temporizadoresPiscada = [];
    if (quadroPiscada !== null) {
      window.cancelAnimationFrame(quadroPiscada);
      quadroPiscada = null;
    }
    restaurarOlhosAvatar();
  }

  function executarPiscadaAvatar() {
    if (
      movimentoReduzido ||
      !widget.classList.contains("is-open") ||
      avatarPiscando
    ) return;

    avatarPiscando = true;
    olhosAvatar.forEach((olho) => { olho.style.opacity = "0"; });
    palpebrasAvatar.forEach((palpebra) => {
      palpebra.style.display = "inline";
      palpebra.style.visibility = "visible";
      palpebra.style.opacity = "0";
    });
    quadroPiscada = window.requestAnimationFrame(() => {
      quadroPiscada = null;
      if (!widget.classList.contains("is-open")) return;
      palpebrasAvatar.forEach((palpebra) => { palpebra.style.opacity = "1"; });
    });

    const ocultar = window.setTimeout(() => {
      temporizadoresPiscada = temporizadoresPiscada.filter((id) => id !== ocultar);
      if (!widget.classList.contains("is-open")) return;
      palpebrasAvatar.forEach((palpebra) => { palpebra.style.opacity = "0"; });
      const restaurar = window.setTimeout(() => {
        temporizadoresPiscada = temporizadoresPiscada.filter((id) => id !== restaurar);
        if (!widget.classList.contains("is-open")) return;
        restaurarOlhosAvatar();
      }, 65);
      temporizadoresPiscada.push(restaurar);
    }, 110);
    temporizadoresPiscada.push(ocultar);
  }

  function agendarPiscadaAvatar() {
    if (movimentoReduzido || !widget.classList.contains("is-open")) return;
    temporizadorPiscada = window.setTimeout(() => {
      temporizadorPiscada = null;
      if (!widget.classList.contains("is-open")) return;
      executarPiscadaAvatar();
      agendarPiscadaAvatar();
    }, 3500 + Math.random() * 3000);
  }

  function abrirWidget() {
    atualizarNotificacao(false);
    ajudaExibidaNestaAbertura = false;
    digitando = false;
    window.clearTimeout(temporizadorFimDigitacao);
    temporizadorFimDigitacao = null;
    widget.classList.add("is-open");
    pararPiscadasAvatar();
    agendarPiscadaAvatar();
    animarAvatar("abertura");
    launcher.setAttribute("aria-expanded", "true");
    panel.setAttribute("aria-hidden", "false");
    panel.inert = false;
    agendarAjudaInatividade();
    window.requestAnimationFrame(() => input.focus());
  }

  function alternarExpansao() {
    const expandido = widget.classList.toggle("is-expanded");
    expandButton.setAttribute(
      "aria-label",
      expandido ? "Reduzir chat" : "Expandir chat",
    );
    reavaliarBalaoAvatar();
  }

  function fecharWidget(devolverFoco = true) {
    cancelarAjudaInatividade();
    window.clearTimeout(temporizadorFimDigitacao);
    temporizadorFimDigitacao = null;
    digitando = false;
    ocultarReacaoAvatar();
    widget.classList.remove("is-open");
    pararPiscadasAvatar();
    widget.classList.remove("is-expanded");
    expandButton.setAttribute("aria-label", "Expandir chat");
    launcher.setAttribute("aria-expanded", "false");
    panel.setAttribute("aria-hidden", "true");
    panel.inert = true;
    if (devolverFoco) launcher.focus();
  }

  function adicionarMensagem(papel, texto) {
    const artigo = document.createElement("article");
    artigo.className = `argo-message argo-message--${papel}`;

    const paragrafo = document.createElement("p");
    paragrafo.textContent = texto;

    const horario = document.createElement("time");
    atualizarHorario(horario);
    artigo.append(paragrafo, horario);
    messages.appendChild(artigo);
    messages.scrollTop = messages.scrollHeight;
    return paragrafo;
  }

  function prepararApresentacaoInicial() {
    if (!apresentacaoInicial) return;

    const texto = apresentacaoInicial.querySelector("p");
    if (!texto || apresentacaoInicial.querySelector(".argo-welcome-actions")) return;

    texto.textContent =
      "Olá! Seja bem-vindo!\n\n" +
      "Sou o Argô, assistente virtual do projeto. Estou aqui para ajudar você a conhecer o ARGOS, entender como funciona e descobrir nossas soluções.\n\n" +
      "Que tal experimentar uma demonstração do reconhecimento de gestos? Você poderá conhecer um pouco da tecnologia na prática!";

    const acoes = document.createElement("div");
    acoes.className = "argo-welcome-actions";

    const experimentar = document.createElement("button");
    experimentar.type = "button";
    experimentar.className = "argo-welcome-primary";
    experimentar.textContent = "Sim, quero experimentar!";
    experimentar.addEventListener("click", () => {
      const demonstracao = document.getElementById("produto");
      fecharWidget();
      if (demonstracao) window.location.hash = demonstracao.id;
    });

    const continuar = document.createElement("button");
    continuar.type = "button";
    continuar.className = "argo-welcome-secondary";
    continuar.textContent = "Agora não, preciso de outra coisa.";
    continuar.addEventListener("click", () => {
      apresentacaoInicial.remove();
      const textoSugestoes = adicionarMensagem(
        "assistant",
        "Escolha um assunto para começarmos.",
      );
      const mensagemSugestoes = textoSugestoes.closest(".argo-message");
      mensagemSugestoes.classList.add("argo-suggestion-message");
      sugestoes.hidden = false;
      mensagemSugestoes.insertBefore(sugestoes, mensagemSugestoes.querySelector("time"));
      messages.scrollTop = messages.scrollHeight;
      input.focus();
    });

    acoes.append(experimentar, continuar);
    apresentacaoInicial.appendChild(acoes);
  }

  launcher.addEventListener("click", abrirWidget);
  widget.addEventListener("click", registrarInteracaoWidget);
  widget.addEventListener("pointerdown", registrarInteracaoWidget);
  widget.addEventListener("keydown", registrarInteracaoWidget);
  widget.addEventListener("focusin", registrarInteracaoWidget);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelarAjudaInatividade();
    else agendarAjudaInatividade();
  });
  avatarButton.addEventListener("click", () => {
    animarAvatar("clique");
    cliquesAvatar += 1;
    if (cliquesAvatar <= limiteCliquesAvatar) return;
    if (cliquesAvatar === limiteCliquesAvatar + 1) {
      mostrarFalaAvatar("Você me descobriu!");
      return;
    }
    mostrarReacaoAvatar();
  });
  avatarButton.addEventListener("animationend", () => {
    avatarButton.classList.remove("is-reacting", "is-reacting-on-open");
  });
  window.addEventListener("resize", reavaliarBalaoAvatar);
  closeButton.addEventListener("click", () => fecharWidget());
  expandButton.addEventListener("click", alternarExpansao);

  document.addEventListener("keydown", (evento) => {
    if (
      evento.key === "Escape" &&
      widget.classList.contains("is-open") &&
      !authDialog?.open
    ) {
      fecharWidget();
    }
  });

  input.addEventListener("input", () => {
    registrarDigitacao();
    if (input.value.trim() && apresentacaoInicial.isConnected) {
      apresentacaoInicial.remove();
    }
    ajustarCampo();
  });
  input.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" && !evento.shiftKey) {
      evento.preventDefault();
      form.requestSubmit();
    }
  });

  widget.querySelectorAll(".argo-chip").forEach((botao) => {
    botao.addEventListener("click", () => {
      if (enviando) return;
      input.value = botao.textContent.trim();
      botao.closest(".argo-suggestion-message")?.remove();
      ajustarCampo();
      // a sugestão já é a pergunta: envia direto, sem precisar clicar em enviar
      form.requestSubmit();
    });
  });

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const mensagem = input.value.trim();
    if (!mensagem || enviando) return;

    messages.querySelectorAll(".argo-retry").forEach((botao) => botao.remove());

    if (apresentacaoInicial.isConnected) apresentacaoInicial.remove();
    adicionarMensagem("user", mensagem);
    input.value = "";
    enviando = true;
    cancelarAjudaInatividade();
    window.clearTimeout(temporizadorFimDigitacao);
    temporizadorFimDigitacao = null;
    digitando = false;
    input.disabled = true;
    ajustarCampo();
    const respostaPendente = adicionarMensagem(
      "assistant",
      "Argô está preparando uma resposta",
    );
    const mensagemPendente = respostaPendente.closest(".argo-message");
    const historicoTentativa = historico.slice();
    respostaPendente.classList.add("argo-sr-only");
    respostaPendente.setAttribute("role", "status");
    mensagemPendente.classList.add("argo-thinking");
    const indicador = document.createElement("span");
    indicador.className = "argo-activity";
    indicador.setAttribute("aria-hidden", "true");
    for (let indice = 0; indice < 3; indice += 1) {
      indicador.appendChild(document.createElement("i"));
    }
    mensagemPendente.appendChild(indicador);

    function concluirResposta(texto) {
      respostaPendente.classList.remove("argo-sr-only");
      respostaPendente.removeAttribute("role");
      respostaPendente.textContent = texto;
      mensagemPendente.classList.remove("argo-thinking");
      indicador.remove();
    }

    function mensagemErroChat(codigo) {
      if (codigo === "conexao") return "Ops! Não consegui me conectar agora. Que tal tentar novamente?";
      if (codigo === "invalida") return "Ops! Recebi uma resposta incompleta. Você pode tentar novamente?";
      if (codigo === "limite") return "Estou recebendo muitas mensagens agora. Tente novamente em alguns minutos.";
      if (codigo === "servico") return "O assistente está temporariamente indisponível. Que tal tentar novamente?";
      if (codigo === "resposta") return "Não consegui processar essa mensagem. Confira o texto e tente novamente.";
      return "Ops! Não consegui responder agora. Que tal tentar novamente?";
    }

    async function pedirRespostaChat() {
      try {
        const resposta = await fetch(API + "/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mensagem, historico: historicoTentativa }),
        });
        if (!resposta.ok) {
          if (resposta.status === 429) throw { tipo: "limite" };
          if (resposta.status >= 500) throw { tipo: "servico" };
          throw { tipo: "resposta" };
        }
        let dados;
        try {
          dados = await resposta.json();
        } catch {
          throw { tipo: "invalida" };
        }
        if (!dados || typeof dados.resposta !== "string" || !dados.resposta.trim()) {
          throw { tipo: "invalida" };
        }

        concluirResposta(dados.resposta.trim());
        retry.remove();
        if (!widget.classList.contains("is-open")) atualizarNotificacao(true);
        historico.push(
          { role: "user", content: mensagem },
          { role: "assistant", content: dados.resposta.trim() },
        );
      } catch (erro) {
        const tipo = erro?.tipo || "conexao";
        concluirResposta(mensagemErroChat(tipo));
        retry.hidden = false;
        retry.disabled = false;
      } finally {
        enviando = false;
        input.disabled = false;
        ajustarCampo();
        if (widget.classList.contains("is-open")) input.focus();
        agendarAjudaInatividade();
      }
    }

    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "argo-retry";
    retry.textContent = "Tentar novamente";
    retry.hidden = true;
    retry.addEventListener("click", async () => {
      if (enviando) return;
      enviando = true;
      cancelarAjudaInatividade();
      retry.disabled = true;
      retry.hidden = true;
      respostaPendente.textContent = "Argô está preparando uma resposta";
      respostaPendente.classList.add("argo-sr-only");
      respostaPendente.setAttribute("role", "status");
      mensagemPendente.classList.add("argo-thinking");
      mensagemPendente.appendChild(indicador);
      await pedirRespostaChat();
    });
    mensagemPendente.appendChild(retry);
    await pedirRespostaChat();

  });

  const horarioInicial = messages.querySelector("[data-chat-time]");
  atualizarNotificacao(true);
  if (horarioInicial) atualizarHorario(horarioInicial);
  sugestoes.hidden = true;
  prepararApresentacaoInicial();
  ajustarCampo();
})();
