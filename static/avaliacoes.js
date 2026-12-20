// Avaliações dos produtos: nota média no card e, dentro de "Avaliações", a lista e o formulário.
// Todo texto vindo do servidor entra na página com textContent (nunca innerHTML).
(() => {
  const estrelas = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
  const um = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const textoResumo = (media, total) =>
    total ? `${um(media)} de 5 · ${total} ${total === 1 ? "avaliação" : "avaliações"}` : "Sem avaliações ainda";

  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function data(valor) {
    // o SQLite devolve a data em UTC sem fuso; o PostgreSQL já traz o fuso
    let s = String(valor).replace(" ", "T");
    if (!/[zZ]|[+-]\d\d:?\d\d$/.test(s)) s += "Z";
    const d = new Date(s);
    return isNaN(d) ? "" : d.toLocaleDateString("pt-BR");
  }

  function desenharResumo(resumo, media, total) {
    resumo.replaceChildren();
    const est = el("span", "estrelas", total ? estrelas(media) : "☆☆☆☆☆");
    est.setAttribute("aria-hidden", "true");
    resumo.append(est, el("span", "", textoResumo(media, total)));
  }

  function montarCard(card, produto) {
    const id = produto.id;
    const resumo = el("p", "nota-resumo");
    desenharResumo(resumo, produto.media, produto.total_avaliacoes);
    const detalhes = el("details", "avaliacoes");
    detalhes.append(el("summary", "", "Ver e deixar avaliação"));
    const corpo = el("div", "av-corpo");
    detalhes.append(corpo);
    card.append(resumo, detalhes);

    async function carregar() {
      corpo.replaceChildren(el("p", "", "Carregando…"));
      try {
        const r = await fetch(`${API}/api/produtos/${id}/avaliacoes`);
        if (!r.ok) throw new Error();
        const d = await r.json();
        desenharResumo(resumo, d.media, d.total);
        corpo.replaceChildren(lista(d), d.logado ? formulario(d.minha) : convite());
      } catch {
        corpo.replaceChildren(el("p", "", "Não foi possível carregar as avaliações."));
      }
    }

    function lista(d) {
      if (!d.avaliacoes.length) return el("p", "av-vazio", "Seja a primeira pessoa a avaliar.");
      const ul = el("ul", "av-lista");
      d.avaliacoes.forEach((a) => {
        const li = el("li");
        const topo = el("div", "av-topo");
        const est = el("span", "estrelas", estrelas(a.nota));
        est.setAttribute("role", "img");
        est.setAttribute("aria-label", `Nota ${a.nota} de 5`);
        topo.append(est, el("strong", "", a.autor), el("span", "av-data", data(a.criado_em)));
        li.append(topo);
        if (a.comentario) li.append(el("p", "", a.comentario));
        ul.append(li);
      });
      return ul;
    }

    function convite() {
      const caixa = el("div", "av-convite");
      caixa.append(el("p", "", "Entre na sua conta para avaliar este produto."));
      const b = el("button", "btn alt", "Entrar");
      b.type = "button";
      b.addEventListener("click", () => document.querySelector("#auth-bar .auth-btn")?.click());
      caixa.append(b);
      return caixa;
    }

    function formulario(minha) {
      const f = el("form", "av-form");
      f.noValidate = true;
      const grupo = el("fieldset", "av-notas");
      grupo.append(el("legend", "", "Sua nota"));
      for (let n = 1; n <= 5; n++) {
        const rotulo = el("label", "av-nota");
        const radio = el("input");
        radio.type = "radio";
        radio.name = `nota-${id}`;
        radio.value = n;
        if (minha && minha.nota === n) radio.checked = true;
        rotulo.append(radio, el("span", "", `${n} ★`));
        grupo.append(rotulo);
      }
      const rotuloCom = el("label", "", "Comentário (opcional)");
      const area = el("textarea");
      area.rows = 3;
      area.maxLength = 500;
      area.value = minha ? minha.comentario : "";
      rotuloCom.append(area);
      const enviar = el("button", "btn", minha ? "Atualizar avaliação" : "Enviar avaliação");
      enviar.type = "submit";
      const msg = el("p", "av-msg");
      msg.setAttribute("role", "status");
      f.append(grupo, rotuloCom, enviar, msg);

      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const marcada = f.querySelector("input[type=radio]:checked");
        if (!marcada) {
          msg.className = "av-msg erro";
          msg.textContent = "Escolha uma nota de 1 a 5.";
          return;
        }
        enviar.disabled = true;
        msg.className = "av-msg";
        msg.textContent = "Enviando…";
        try {
          const r = await fetch(`${API}/api/produtos/${id}/avaliacoes`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nota: Number(marcada.value), comentario: area.value.trim() }),
          });
          const d = await r.json().catch(() => ({}));
          if (r.status === 401) {
            await carregar(); // a sessão acabou: mostra o convite para entrar
            return;
          }
          if (!r.ok) throw new Error(d.erro);
          await carregar();
          const novo = corpo.querySelector(".av-msg");
          if (novo) {
            novo.className = "av-msg ok";
            novo.textContent = "Avaliação salva. Obrigado!";
          }
        } catch (err) {
          msg.className = "av-msg erro";
          msg.textContent = err.message || "Não foi possível enviar a avaliação.";
          enviar.disabled = false;
        }
      });
      return f;
    }

    detalhes.addEventListener("toggle", () => {
      if (detalhes.open) carregar();
    });
    detalhes.addEventListener("recarregar", carregar);
  }

  document.addEventListener("produtos:carregados", (e) => {
    const cards = document.querySelectorAll("#listaProdutos .card");
    e.detail.forEach((produto, i) => cards[i] && montarCard(cards[i], produto));
  });

  // depois de entrar ou criar conta, atualiza os painéis que estiverem abertos
  document.getElementById("auth-dialog")?.addEventListener("close", () =>
    document.querySelectorAll("details.avaliacoes[open]").forEach((d) => d.dispatchEvent(new Event("recarregar"))),
  );
})();
