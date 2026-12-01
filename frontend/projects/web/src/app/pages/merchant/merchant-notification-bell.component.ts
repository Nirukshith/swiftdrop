import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, HostListener, inject, OnDestroy, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MerchantCredentialClaim, MerchantNotification, MerchantNotificationsService } from './merchant-notifications.service';

@Component({
  selector: 'app-merchant-notification-bell',
  standalone: true,
  imports: [CommonModule],
  styleUrls: ['./merchant-mobile.css'],
  styles: [`
    @media (max-width: 639px) {
      #merchant-notification-dropdown {
        position: fixed; left: 1rem; right: 1rem; top: calc(4.75rem + env(safe-area-inset-top, 0px));
        width: auto; max-height: calc(100dvh - 11rem); display: flex; flex-direction: column;
      }
      #merchant-notification-dropdown > div:first-child { flex-wrap: wrap; gap: .5rem; flex-shrink: 0; }
      #merchant-notification-dropdown ul { min-height: 0; max-height: min(360px, calc(100dvh - 17rem)); overflow-y: auto; }
      #merchant-action-toast { left: 1rem; right: 1rem; top: 8.5rem; max-width: none; }
      #merchant-claim-error { left: 1rem; right: 1rem; bottom: calc(6rem + env(safe-area-inset-bottom, 0px)); max-width: none; }
    }
    @media (max-width: 639px) and (max-height: 480px) {
      #merchant-notification-dropdown { top: .5rem; bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px)); max-height: none; }
      #merchant-notification-dropdown ul { flex: 1; max-height: none; }
    }
  `],
  template: `
    <div class="relative" id="merchant-notifications">
      <button
        type="button"
        id="merchant-notification-bell-btn"
        (click)="toggle()"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="notifications.unreadCount() ? notifications.unreadCount() + ' unread notifications' : 'Notifications'"
        class="relative grid h-11 w-11 place-items-center rounded-xl border border-[#e8e2dc] bg-white text-[#6f6d85] shadow-sm transition hover:border-[#a53a26]/40 hover:text-[#a53a26] focus:outline-none focus:ring-2 focus:ring-[#a53a26]/20 cursor-pointer"
      >
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>
        </svg>
        @if (notifications.unreadCount() > 0) {
          <span id="merchant-notification-badge" class="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#a53a26] px-1 text-[11px] font-bold text-white shadow ring-2 ring-white">{{ notifications.unreadCount() > 9 ? '9+' : notifications.unreadCount() }}</span>
        }
      </button>

      @if (open()) {
        <div id="merchant-notification-dropdown" role="dialog" aria-label="Notifications" class="absolute right-0 top-14 z-50 w-80 sm:w-96 rounded-2xl border border-[#e8e2dc] bg-white shadow-[0_12px_32px_rgba(33,31,50,0.12)] overflow-hidden">
          <div class="flex items-center justify-between px-4 py-3 border-b border-[#f0ebe5] bg-[#faf8f6]">
            <div class="flex items-center gap-2"><span class="text-sm font-black text-[#1d1b2c]">Notifications</span>
              @if (notifications.unreadCount() > 0) { <span class="rounded-full bg-[#a53a26] px-2 py-0.5 text-[10px] font-bold text-white">{{ notifications.unreadCount() }} new</span> }
            </div>
            @if (notifications.unreadCount() > 0) { <button type="button" id="merchant-notification-mark-all" (click)="notifications.markAllRead()" class="rounded-full px-2.5 py-1 text-xs font-bold text-[#a53a26] transition-colors hover:bg-[#faf0ec] hover:text-[#7e2615] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a53a26]/40 cursor-pointer">Mark all read</button> }
            <button type="button" aria-label="Close notifications" (click)="open.set(false)" class="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg text-[#6f6d85] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a53a26]/40">×</button>
          </div>
          @if (notifications.notifications().length === 0) {
            <div id="merchant-notification-empty" class="px-4 py-8 text-center"><p class="text-sm font-bold text-[#1d1b2c]">You're all caught up</p><p class="mt-1 text-xs text-[#6f6d85]">Merchant portal activity will appear here.</p></div>
          } @else {
            <ul class="max-h-[360px] overflow-y-auto divide-y divide-[#f0ebe5]" role="list">
              @for (item of notifications.notifications(); track item.id) {
                <li><button type="button" (click)="openItem(item)" class="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-[#faf8f6] transition-colors cursor-pointer" [class.bg-[#fff8f5]]="!item.read">
                  <span class="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white" [class.bg-[#a53a26]]="item.kind !== 'error'" [class.bg-rose-600]="item.kind === 'error'">
                    @if (item.kind === 'error') { <span aria-hidden="true">!</span> } @else { <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> }
                  </span>
                  <span class="flex-1 min-w-0"><span class="block text-xs font-bold text-[#1d1b2c]">{{ item.title }}</span><span class="block mt-0.5 text-xs text-[#6f6d85]">{{ item.message }}</span><span class="block mt-1 text-[11px] text-[#a09eaf]">{{ item.createdAt | date: 'shortTime' }}</span></span>
                  @if (!item.read) { <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#a53a26]" aria-label="Unread"></span> }
                </button></li>
              }
            </ul>
            @if (notifications.hasLocalActivity()) {
              <div class="px-4 py-2.5 border-t border-[#f0ebe5] text-right"><button type="button" (click)="notifications.clearAll()" class="text-xs font-semibold text-[#6f6d85] hover:text-[#a53a26] cursor-pointer">Clear local activity</button></div>
            }
          }
        </div>
      }
    </div>

    @if (notifications.toast(); as toast) {
      <div id="merchant-action-toast" role="status" class="fixed right-4 top-20 z-[80] flex max-w-sm items-start gap-3 rounded-2xl border px-4 py-3 shadow-lg" [class.border-rose-200]="toast.kind === 'error'" [class.bg-rose-50]="toast.kind === 'error'" [class.text-rose-900]="toast.kind === 'error'" [class.border-[#a53a26]/20]="toast.kind !== 'error'" [class.bg-white]="toast.kind !== 'error'" [class.text-[#1d1b2c]]="toast.kind !== 'error'">
        <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#a53a26]/10 text-[#a53a26]" [class.bg-rose-100]="toast.kind === 'error'" [class.text-rose-700]="toast.kind === 'error'">{{ toast.kind === 'error' ? '!' : '✓' }}</span>
        <span class="min-w-0 flex-1"><span class="block text-xs font-bold">{{ toast.title }}</span><span class="mt-0.5 block text-xs">{{ toast.message }}</span></span>
        <button type="button" (click)="notifications.dismissToast()" aria-label="Dismiss notification" class="grid h-11 w-11 shrink-0 place-items-center text-sm font-bold opacity-70 hover:opacity-100">×</button>
      </div>
    }

    @if (credentialClaim(); as credentials) {
      <div class="fixed inset-0 z-[90] grid place-items-center bg-black/40 p-4" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="merchant-secret-title" class="merchant-dialog w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
          <h2 id="merchant-secret-title" class="text-lg font-black text-[#1d1b2c]">API credentials</h2>
          <p class="mt-2 text-sm text-[#6f6d85]">Save these credentials in your shop integration. You can view them on the API Credentials page until you finish or sign out.</p>
          <label class="mt-4 block text-xs font-bold text-[#6f6d85]">Client ID</label>
          <code class="mt-1 block break-all rounded-lg bg-[#faf8f6] p-3 text-sm">{{ credentials.clientId }}</code>
          <label class="mt-4 block text-xs font-bold text-[#6f6d85]">Client Secret</label>
          <div class="mt-1 flex items-center gap-2 rounded-lg bg-[#faf8f6] p-3">
            <code class="min-w-0 flex-1 break-all text-sm">{{ secretVisible() ? credentials.clientSecret : '••••••••••••••••••••••••' }}</code>
            <button type="button" (click)="toggleSecretVisibility()" [attr.aria-label]="secretVisible() ? 'Hide client secret' : 'Show client secret'" [attr.aria-pressed]="secretVisible()" class="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-[#6f6d85] hover:bg-white hover:text-[#a53a26]">
              @if (secretVisible()) {
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 9 4.5 10 7-.4 1-1.2 2.1-2.3 3.2M6.2 6.2C3.9 7.6 2.5 9.6 2 12c.6 1.5 2.3 3.6 5.1 5.1A10.6 10.6 0 0 0 12 18c1 0 2-.2 2.9-.5"/></svg>
              } @else {
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
              }
            </button>
          </div>
          <button type="button" (click)="openCredentials.emit(); dismissCredentials()" class="mt-5 w-full rounded-xl bg-[#a53a26] px-4 py-3 text-sm font-bold text-white">Open API Credentials</button>
        </section>
      </div>
    }
    @if (claimError()) {
      <div id="merchant-claim-error" role="alert" class="fixed bottom-4 right-4 z-[90] max-w-sm rounded-xl border border-rose-200 bg-white p-4 text-sm text-rose-800 shadow-lg">
        {{ claimError() }} <button type="button" class="ml-2 font-bold" (click)="claimError.set('')" aria-label="Dismiss">×</button>
      </div>
    }
  `,
})
export class MerchantNotificationBellComponent implements OnInit, OnDestroy {
  readonly openCredentials = output<void>();
  readonly notifications = inject(MerchantNotificationsService);
  readonly open = signal(false);
  readonly secretVisible = signal(false);
  private readonly destroyRef = inject(DestroyRef);
  private readonly revealedCredentials = signal<{ owner: string | null; claim: MerchantCredentialClaim } | null>(null);
  readonly credentialClaim = computed(() => {
    const credentials = this.revealedCredentials();
    return credentials && credentials.owner === this.notifications.owner() ? credentials.claim : null;
  });
  readonly claimError = signal('');
  private refreshTimer: ReturnType<typeof setInterval> | undefined;

  ngOnInit(): void {
    this.notifications.refresh();
    this.refreshTimer = setInterval(() => this.notifications.refresh(), 30_000);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.dismissCredentials();
    this.notifications.clearCredentialClaim();
  }

  toggle(): void {
    this.open.update((value) => !value);
    if (this.open()) this.notifications.refresh();
  }

  openItem(item: MerchantNotification): void {
    this.open.set(false);
    if ((item.type === 'CREDENTIALS_ISSUED' || item.type === 'CREDENTIALS_REPLACED') && item.credentialAvailable && typeof item.id === 'string') {
      this.claimError.set('');
      const owner = this.notifications.owner();
      this.notifications.claimCredential(item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (claim) => {
          this.notifications.holdCredentialClaim(claim);
          this.secretVisible.set(false);
          this.revealedCredentials.set({ owner, claim });
        },
        error: (error: { status?: number }) => this.claimError.set(error.status === 410
          ? 'This one-time secret has expired. Ask an administrator to replace the credentials again.'
          : 'The one-time secret could not be retrieved. Contact an administrator if it was already viewed.'),
      });
    } else {
      this.notifications.markRead(item.id);
    }
  }

  dismissCredentials(): void {
    this.revealedCredentials.set(null);
    this.secretVisible.set(false);
  }

  toggleSecretVisibility(): void {
    this.secretVisible.update((visible) => !visible);
  }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void { this.open.set(false); }

  @HostListener('document:click', ['$event'])
  closeOnOutsideClick(event: MouseEvent): void {
    if (this.open() && !(event.target as HTMLElement | null)?.closest('#merchant-notifications')) this.open.set(false);
  }
}
