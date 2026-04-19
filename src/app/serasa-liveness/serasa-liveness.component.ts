import {
  Component,
  ViewEncapsulation,
  AfterViewInit,
  OnDestroy,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';

declare global {
  interface Window {
    Alwm: any;
    alwmAsyncInit: (() => void) | undefined;
    [key: string]: any;
  }
}

// URL do AllowMe staging — localhost:4200 já está na whitelist
const SDK_URL =
  'https://stage-sdk-js.allowme.com.br/v3/facetec/allowme.min.js';
const SDK_SCRIPT_ID = 'allowme-sdk-script';

// O SDK AllowMe expõe sempre o global "Alwm"
const SDK_GLOBAL_CANDIDATES = ['Alwm'];

const ERROS_CONHECIDOS: Record<string, string> = {
  '100-0': 'Erro desconhecido no SDK',
  '100-1': 'Erro interno no SDK',
  '100-2': 'Chaves FaceTec inválidas',
  '200-0': 'SDK nunca inicializado',
  '200-2': 'Problemas de rede',
  '200-3': 'Chave inválida do dispositivo',
  '200-5': 'Dispositivo não suportado',
  '200-6': 'Dispositivo em modo paisagem',
  '200-8': 'Chave expirada ou inválida',
  '200-9': 'IFrame não permitido sem permissão',
  '200-12': 'HTTP remoto não suportado (requer HTTPS)',
  '300-2': 'Tempo esgotado',
  '300-7': 'Usuário cancelou',
  '300-12': 'Câmera não habilitada',
};

export interface LogEntry {
  time: string;
  message: string;
  type: 'info' | 'success' | 'error';
}

export interface LivenessResult {
  images: string[];
  event: string;
}

@Component({
  selector: 'app-serasa-liveness',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './serasa-liveness.component.html',
  styleUrl: './serasa-liveness.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class SerasaLivenessComponent implements AfterViewInit, OnDestroy {
  // API Key editável — cole a chave do AllowMe staging aqui ou via input
  apiKey = signal('');

  // Referência ao global SDK detectado em runtime
  private sdk: any = null;

  sdkPronto = signal(false);
  biometriaConfigurada = signal(false);
  isLoading = signal(false);
  isCapturing = signal(false);
  result = signal<LivenessResult | null>(null);
  errorMessage = signal<string>('');
  logs = signal<LogEntry[]>([]);

  // expõe o sinal status para o template (idle / error / success)
  status = signal<'idle' | 'success' | 'error'>('idle');

  private _origLog = console.log.bind(console);
  private _origWarn = console.warn.bind(console);
  private _origError = console.error.bind(console);
  private _origInfo = console.info.bind(console);

  ngAfterViewInit(): void {
    this.interceptarConsole();
  }

  ngOnDestroy(): void {
    this.restaurarConsole();
  }

  // ─── Passo 1: Inicializar SDK ─────────────────────────────────────────────

  inicializarSDK(): void {
    if (!this.apiKey().trim()) {
      this.log('Informe a API Key antes de inicializar.', 'error');
      return;
    }
    this.log('Inicializando SDK com a API Key...', 'info');
    this.isLoading.set(true);

    if (document.getElementById(SDK_SCRIPT_ID)) {
      // Script já carregado — chama init direto
      this.chamarInit();
      return;
    }

    const script = document.createElement('script');
    script.id = SDK_SCRIPT_ID;
    script.async = true;
    script.defer = true;
    script.src = SDK_URL;

    // Usa onload (igual à POC HTML que funciona) — NÃO usa alwmAsyncInit
    // O alwmAsyncInit dispara cedo demais, antes do FaceTec estar pronto
    script.onload = () => {
      this.log('Script AllowMe SDK carregado.', 'info');
      this.aguardarAlwmEInit();
    };
    script.onerror = () => {
      this.log('Erro ao carregar o script do SDK.', 'error');
      this.isLoading.set(false);
      this.status.set('error');
      this.errorMessage.set('Erro ao carregar o script do SDK. Verifique a URL.');
    };
    document.head.appendChild(script);
    this.log('Script injetado — aguardando onload...', 'info');
  }

  // Polling igual ao da POC HTML — espera Alwm aparecer na window
  private aguardarAlwmEInit(): void {
    if (typeof window['Alwm'] === 'undefined') {
      this.log('Aguardando objeto Alwm ficar disponível...', 'info');
      setTimeout(() => this.aguardarAlwmEInit(), 500);
      return;
    }
    this.chamarInit();
  }

  private chamarInit(): void {
    this.sdk = window['Alwm'];
    this.log('✅ SDK detectado: window.Alwm', 'success');
    this.log(
      'Métodos disponíveis (antes do init): ' + Object.keys(this.sdk).join(', '),
      'info'
    );

    // Timeout de 20s — o FaceTec faz requisições pesadas durante init()
    const timeout = setTimeout(() => {
      this.log(
        '⏱️ Timeout: init() não respondeu em 20s. Verifique a aba Network do DevTools — alguma requisição do SDK pode estar falhando.',
        'error'
      );
      this.isLoading.set(false);
      this.status.set('error');
      this.errorMessage.set('Timeout ao inicializar o SDK. Verifique o Network.');
    }, 20000);

    this.sdk
      .init({ apiKey: this.apiKey() })
      .then(() => {
        clearTimeout(timeout);
        this.log(
          'Métodos disponíveis após init: ' + Object.keys(this.sdk).join(', '),
          'info'
        );
        this.log('SDK inicializado com sucesso!', 'success');
        this.isLoading.set(false);
        this.sdkPronto.set(true);
      })
      .catch((error: any) => {
        clearTimeout(timeout);
        this.log('Erro ao inicializar SDK: ' + JSON.stringify(error), 'error');
        this.isLoading.set(false);
        this.status.set('error');
        this.errorMessage.set('Erro ao inicializar. Verifique a API Key.');
      });
  }

  // ─── Passo 2: Configurar Biometria ────────────────────────────────────────

  configurarBiometria(): void {
    this.log('Configurando Biometria Facial...', 'info');
    this.isLoading.set(true);

    const customOptions = {
      wizard: {
        enabled: true,
        titleColor: '#2a5595',
        titleAlign: 'center',
        buttonCloseEnabled: true,
        buttonTextColor: '#ffffff',
        buttonBackgroundNormalColor: '#2a5595',
        buttonBackgroundHighlightColor: '#1d4170',
        buttonBackgroundDisabledColor: '#5e6976',
        instructionsScreen: {
          logoBackgroundColor: '#e1e4ef',
          iconBackgroundColor: '#2a5595',
          itemColor: '#4b5563',
        },
      },
      faceTecCustomization: {
        loadingBackgroundColor: '#f4f6f9',
        guidanceForegroundColor: '#1d4f91',
        guidanceRetryScreenImageBorderColor: '#1d4f91',
        guidanceRetryScreenOvalStrokeColor: '#1d4f91',
        buttonNormalColor: '#1d4f91',
        buttonHighlightColor: '#163d73',
        buttonTextNormalColor: '#ffffff',
        cancelButton: true,
        vocalGuidanceEnabled: false,
      },
    };

    const setupFn = this.sdk.setupLiveness ?? this.sdk.setup;
    this.log(
      'Função de setup: ' +
        (this.sdk.setupLiveness
          ? 'setupLiveness'
          : this.sdk.setup
          ? 'setup'
          : 'NENHUMA'),
      'info'
    );

    if (!setupFn) {
      this.log('Nenhuma função de setup encontrada!', 'error');
      this.isLoading.set(false);
      this.status.set('error');
      this.errorMessage.set('Método de setup não encontrado no SDK.');
      return;
    }

    try {
      const promise = setupFn.call(this.sdk, {
        options: customOptions,
        callback: (cb: any) =>
          this.log('setupLiveness callback: ' + JSON.stringify(cb), 'info'),
      });

      if (promise && typeof promise.then === 'function') {
        promise
          .then(() => {
            this.log('Biometria Facial configurada com sucesso!', 'success');
            this.isLoading.set(false);
            this.biometriaConfigurada.set(true);
          })
          .catch((error: any) => {
            this.log(
              'Erro ao configurar Biometria: ' + JSON.stringify(error),
              'error'
            );
            this.isLoading.set(false);
            this.status.set('error');
            this.errorMessage.set('Erro ao configurar a biometria.');
          });
      } else {
        this.log(
          'setupLiveness não retornou Promise: ' + JSON.stringify(promise),
          'error'
        );
        this.isLoading.set(false);
        this.status.set('error');
        this.errorMessage.set('Resposta inesperada do método de setup.');
      }
    } catch (e: any) {
      this.log('Exceção ao chamar setupLiveness: ' + e.message, 'error');
      this.isLoading.set(false);
      this.status.set('error');
      this.errorMessage.set(e.message);
    }
  }

  // ─── Passo 3: Iniciar Liveness ────────────────────────────────────────────

  iniciarLiveness(): void {
    this.log('Iniciando Biometria Facial (startLiveness)...', 'info');
    this.isCapturing.set(true);
    this.result.set(null);

    this.sdk.startLiveness()
      .then((biometricsResult: any) => {
        this.log(
          'Resultado (then): ' + JSON.stringify(biometricsResult, null, 2),
          'info'
        );

        if (biometricsResult.error) {
          this.descreverErro(biometricsResult.error);
          this.isCapturing.set(false);
          this.status.set('error');
          this.errorMessage.set(
            `Erro code=${biometricsResult.error.code} status=${biometricsResult.error.status}`
          );
          return;
        }

        this.log('Biometria concluída com sucesso!', 'success');
        if (biometricsResult.event) {
          this.log('Event (fingerprint): ' + biometricsResult.event, 'success');
        }
        if (biometricsResult.images) {
          this.log('Imagens capturadas: ' + biometricsResult.images.length, 'info');
        }
        this.result.set({
          images: biometricsResult.images ?? [],
          event: biometricsResult.event ?? '',
        });
        this.isCapturing.set(false);
        this.status.set('success');
      })
      .catch((error: any) => {
        this.log('Resultado (catch): ' + JSON.stringify(error, null, 2), 'error');
        this.descreverErro(error);
        this.isCapturing.set(false);
        this.status.set('error');
        this.errorMessage.set(
          error?.detail ?? `Erro code=${error?.code} status=${error?.status}`
        );
      });
  }

  reiniciar(): void {
    this.result.set(null);
    this.errorMessage.set('');
    this.status.set('idle');
    this.isCapturing.set(false);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private descreverErro(error: any): void {
    if (error?.code !== undefined && error?.status !== undefined) {
      const chave = `${error.code}-${error.status}`;
      const descricao = ERROS_CONHECIDOS[chave];
      if (descricao) {
        this.log('→ ' + descricao, 'error');
      }
    }
  }

  private log(message: string, type: LogEntry['type']): void {
    const time = new Date().toLocaleTimeString('pt-BR');
    this.logs.update((prev) => [...prev, { time, message, type }]);
  }

  private interceptarConsole(): void {
    const capture =
      (type: LogEntry['type']) =>
      (...args: any[]) => {
        const msg = args
          .map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a)))
          .join(' ');
        this.log('[SDK] ' + msg, type);
      };

    console.log = (...args) => {
      this._origLog(...args);
      capture('info')(...args);
    };
    console.info = (...args) => {
      this._origInfo(...args);
      capture('info')(...args);
    };
    console.warn = (...args) => {
      this._origWarn(...args);
      capture('error')(...args);
    };
    console.error = (...args) => {
      this._origError(...args);
      capture('error')(...args);
    };
    console.clear = () =>
      this.log('[console.clear] SDK tentou limpar o console — ignorado.', 'error');
  }

  private restaurarConsole(): void {
    console.log = this._origLog;
    console.info = this._origInfo;
    console.warn = this._origWarn;
    console.error = this._origError;
  }
}
