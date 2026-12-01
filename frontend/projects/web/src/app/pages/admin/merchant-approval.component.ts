import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MerchantApprovalService } from './merchant-approval.service';
import { MerchantSummary } from './merchant-approval.model';
import { MerchantCredentialsComponent } from '../merchant/merchant-credentials.component';
import { MerchantApiCredentials } from '../merchant/merchant.model';

type Action = 'approve' | 'reject' | 'recover';

@Component({
  selector: 'app-merchant-approval',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MerchantCredentialsComponent],
  template: `
    <main class="mx-auto max-w-[1320px] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 space-y-5 sm:space-y-6 pb-16 text-[#211f32]">
      <header class="rounded-[1.5rem] border border-[#e9e3dd] bg-white p-5 sm:p-7 shadow-[0_8px_24px_rgba(42,32,25,0.04)]">
        <div class="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div class="min-w-0">
            <p class="text-xs font-bold uppercase tracking-[0.18em] text-[#9b432f]">SwiftDrop governance</p>
            <h1 class="mt-2 text-2xl sm:text-3xl font-black tracking-[-0.04em]">Merchant approval</h1>
            <p class="mt-2 text-sm text-[#77748a]">Review pending merchant registrations before they receive API access.</p>
          </div>
          <span class="inline-flex w-fit shrink-0 whitespace-nowrap items-center rounded-full border border-[#efcfc3] bg-[#fff5ef] px-3 py-1 text-xs font-bold text-[#9b432f]">
            ADMIN only
          </span>
        </div>
      </header>

      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <label for="merchant-list-status" class="text-sm font-bold text-[#77748a] whitespace-nowrap">Merchant status</label>
          <select id="merchant-list-status" [ngModel]="listStatus()" (ngModelChange)="changeStatus($event)" class="w-full sm:w-auto rounded-full border border-[#e8e4df] bg-[#fbfaf8] px-3.5 py-2 text-sm outline-none focus:border-[#9b432f] focus:ring-2 focus:ring-[#f2e4de]">
            <option value="PENDING">Pending</option><option value="APPROVED">Approved</option>
          </select>
          <p class="text-xs text-[#77748a] whitespace-nowrap">{{ merchantService.totalElements() }} merchants</p>
        </div>
        <div class="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <a routerLink="/admin" class="inline-flex items-center justify-center whitespace-nowrap rounded-full border border-[#e8e4df] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#77748a] transition hover:border-[#d7b4a7] hover:text-[#9b432f]">Admin overview</a>
          <button type="button" class="inline-flex items-center justify-center whitespace-nowrap rounded-full border border-[#e8e4df] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#77748a] transition hover:border-[#d7b4a7] hover:text-[#9b432f]" (click)="reload()">Refresh</button>
        </div>
      </div>

      @if (feedback(); as message) {
        <div role="status" class="rounded-2xl border border-green-200 bg-green-50 p-4 text-xs sm:text-sm font-semibold text-green-800 break-words">{{ message }}</div>
      }

      @if (handoff(); as credentials) {
        <section aria-label="One-time merchant credential handoff">
          <p class="mb-3 text-sm font-bold text-[#211f32]">Credentials for {{ handoffBusinessName() }}</p>
          <app-merchant-credentials
            [credentials]="credentials"
            [showTokenRequest]="false"
            (secretSaved)="clearHandoff()"
          />
          @if (!credentials.clientSecret) {
            <button id="dismiss-merchant-handoff" type="button" class="mt-3 inline-flex items-center justify-center whitespace-nowrap rounded-full border border-[#e8e4df] px-4 py-2 text-sm font-bold text-[#77748a] hover:border-[#d7b4a7] hover:text-[#9b432f]" (click)="clearHandoff()">Close</button>
          }
        </section>
      }

      @if (merchantService.error() && !merchantService.loading()) {
        <div id="merchant-approval-error" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm font-semibold text-red-800" role="alert">
          <span class="min-w-0 flex-1 break-words">{{ merchantService.error() }}</span>
          <button id="merchant-approval-retry" type="button" class="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-[#b23b32] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#922d27]" (click)="reload()">Retry</button>
        </div>
      }

      @if (merchantService.loading()) {
        <div id="merchant-approval-loading" class="rounded-[1.5rem] border border-[#e9e3dd] bg-white p-12 text-center shadow-[0_8px_24px_rgba(42,32,25,0.04)]" role="status">
          <div class="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-[#9b432f] border-t-transparent"></div>
          <p class="text-sm font-semibold text-[#77748a]">Loading pending merchants...</p>
        </div>
      } @else if (merchantService.merchants().length === 0 && !merchantService.error()) {
        <div id="merchant-approval-empty" class="rounded-[1.5rem] border border-dashed border-[#d9d3cd] bg-[#f8f6f3] p-8 sm:p-12 text-center">
          <h2 class="text-lg font-black text-[#211f32]">No pending merchants</h2>
          <p class="mt-2 text-sm text-[#77748a]">New merchant registrations will appear here for review.</p>
        </div>
      } @else if (!merchantService.error()) {
        <section class="overflow-hidden rounded-[1.5rem] border border-[#e9e3dd] bg-white shadow-[0_8px_24px_rgba(42,32,25,0.04)]">
          <!-- Mobile Merchant Cards -->
          <div class="divide-y divide-[#eeeae5] md:hidden">
            @for (merchant of merchantService.merchants(); track merchant.id) {
              <div class="space-y-3 p-4 hover:bg-[#fffaf7]">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-sm font-bold text-slate-900 break-words">{{ merchant.businessName }}</p>
                    <p class="text-xs text-slate-500 break-all">{{ merchant.email }}</p>
                  </div>
                  <span class="shrink-0 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">{{ merchant.status }}</span>
                </div>
                <div class="grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <div class="min-w-0">
                    <span class="block text-[10px] font-bold uppercase tracking-wide text-[#9a97a8]">Contact</span>
                    <span class="block font-medium text-slate-800 break-words">{{ merchant.contactName }}</span>
                    <span class="block text-slate-500 break-all">{{ merchant.phoneNumber }}</span>
                  </div>
                  <div>
                    <span class="block text-[10px] font-bold uppercase tracking-wide text-[#9a97a8]">Submitted</span>
                    <span class="block font-medium text-slate-800">{{ merchant.createdAt | date: 'mediumDate' }}</span>
                    <span class="block text-slate-500">{{ merchant.createdAt | date: 'shortTime' }}</span>
                  </div>
                </div>
                <div class="flex flex-wrap gap-2 pt-1">
                  <button type="button" class="inline-flex flex-1 min-w-[84px] items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600" (click)="selected.set(merchant)">Details</button>
                  @if (merchant.status === 'PENDING') {
                    <button type="button" class="inline-flex flex-1 min-w-[84px] items-center justify-center whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50" [disabled]="isSubmitting() || handoff() !== null" (click)="openApprove(merchant)">Approve</button>
                    <button type="button" class="inline-flex flex-1 min-w-[84px] items-center justify-center whitespace-nowrap rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50" [disabled]="isSubmitting() || handoff() !== null" (click)="openReject(merchant)">Reject</button>
                  }
                  @if (merchant.credentialRecoveryAvailable) {
                    <button type="button" class="inline-flex flex-1 min-w-[140px] items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50" [disabled]="isSubmitting() || handoff() !== null" (click)="openRecover(merchant)">Recover credentials</button>
                  }
                </div>
              </div>
            }
          </div>

          <!-- Desktop Table -->
          <div class="hidden overflow-x-auto md:block">
            <table class="w-full min-w-[760px] text-left text-sm">
              <thead class="border-b border-[#eeeae5] bg-[#f8f6f3] text-xs font-bold uppercase tracking-wide text-[#77748a]">
                <tr>
                  <th class="px-5 py-3">Business</th>
                  <th class="px-5 py-3">Contact</th>
                  <th class="px-5 py-3">Submitted</th>
                  <th class="px-5 py-3">Status</th>
                  <th class="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#eeeae5]">
                @for (merchant of merchantService.merchants(); track merchant.id) {
                  <tr class="hover:bg-[#fffaf7]">
                    <td class="px-5 py-4">
                      <p class="font-bold text-slate-900">{{ merchant.businessName }}</p>
                      <p class="text-xs text-slate-500">{{ merchant.email }}</p>
                    </td>
                    <td class="px-5 py-4">
                      <p class="text-slate-800">{{ merchant.contactName }}</p>
                      <p class="text-xs text-slate-500">{{ merchant.phoneNumber }}</p>
                    </td>
                    <td class="px-5 py-4 whitespace-nowrap">
                      <p class="font-medium text-slate-800">{{ merchant.createdAt | date: 'mediumDate' }}</p>
                      <p class="text-xs text-slate-500">{{ merchant.createdAt | date: 'mediumTime' }}</p>
                    </td>
                    <td class="px-5 py-4"><span class="inline-block whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">{{ merchant.status }}</span></td>
                    <td class="px-5 py-4">
                      <div class="flex justify-end gap-2">
                        <button type="button" class="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600" (click)="selected.set(merchant)">Details</button>
                        @if (merchant.status === 'PENDING') {
                        <button type="button" class="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50" [disabled]="isSubmitting() || handoff() !== null" (click)="openApprove(merchant)">Approve</button>
                        <button type="button" class="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50" [disabled]="isSubmitting() || handoff() !== null" (click)="openReject(merchant)">Reject</button>
                        }
                        @if (merchant.credentialRecoveryAvailable) {
                          <button type="button" class="inline-flex items-center justify-center whitespace-nowrap rounded border px-3 py-1.5 text-xs font-semibold" [disabled]="isSubmitting() || handoff() !== null" (click)="openRecover(merchant)">Recover credentials</button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        @if (merchantService.totalPages() > 1) {
          <nav class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Merchant pages">
            <div class="grid grid-cols-2 gap-2 sm:contents">
              <button type="button" class="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm disabled:opacity-40 sm:order-1" [disabled]="merchantService.currentPage() === 0 || merchantService.loading()" (click)="goToPage(merchantService.currentPage() - 1)">Previous</button>
              <button type="button" class="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm disabled:opacity-40 sm:order-3" [disabled]="merchantService.currentPage() >= merchantService.totalPages() - 1 || merchantService.loading()" (click)="goToPage(merchantService.currentPage() + 1)">Next</button>
            </div>
            <span class="text-center text-sm text-slate-600 sm:order-2">Page {{ merchantService.currentPage() + 1 }} of {{ merchantService.totalPages() }}</span>
          </nav>
        }
      }
    </main>

    @if (!action() && selected(); as merchant) {
      <div class="fixed inset-0 z-10 flex items-center justify-center bg-slate-900/50 p-4" role="presentation" (click)="selected.set(null)">
        <section class="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="merchant-details-title" (click)="$event.stopPropagation()">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
              <h2 id="merchant-details-title" class="text-xl font-bold text-slate-900 break-words">{{ merchant.businessName }}</h2>
              <p class="mt-1 text-xs sm:text-sm text-slate-500 break-all">Merchant ID: {{ merchant.id }}</p>
            </div>
            <button type="button" class="shrink-0 p-1 text-slate-500 hover:text-slate-900" aria-label="Close details" (click)="selected.set(null)"><svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
          </div>
          <dl class="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt class="font-semibold text-slate-500">Contact</dt><dd class="break-words">{{ merchant.contactName }}</dd></div>
            <div><dt class="font-semibold text-slate-500">Status</dt><dd>{{ merchant.status }}</dd></div>
            <div><dt class="font-semibold text-slate-500">Email</dt><dd class="break-all">{{ merchant.email }}</dd></div>
            <div><dt class="font-semibold text-slate-500">Phone</dt><dd class="break-all">{{ merchant.phoneNumber }}</dd></div>
            <div class="sm:col-span-2"><dt class="font-semibold text-slate-500">Submitted</dt><dd>{{ merchant.createdAt | date: 'medium' }}</dd></div>
            @if (merchant.rejectionReason) {
              <div class="sm:col-span-2"><dt class="font-semibold text-slate-500">Rejection reason</dt><dd class="break-words">{{ merchant.rejectionReason }}</dd></div>
            }
          </dl>
          @if (merchant.status === 'PENDING') {
            <div class="mt-6 flex flex-col sm:flex-row sm:justify-end gap-2">
              <button type="button" class="inline-flex w-full sm:w-auto items-center justify-center whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50" [disabled]="isSubmitting() || handoff() !== null" (click)="openApprove(merchant)">Approve</button>
              <button type="button" class="inline-flex w-full sm:w-auto items-center justify-center whitespace-nowrap rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50" [disabled]="isSubmitting() || handoff() !== null" (click)="openReject(merchant)">Reject</button>
            </div>
          }
        </section>
      </div>
    }

    @if (action(); as currentAction) {
      @if (selected(); as merchant) {
        <div class="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/50 p-4" role="presentation">
          <section class="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-xl" role="dialog" aria-modal="true" [attr.aria-labelledby]="currentAction + '-merchant-title'">
            <h2 [id]="currentAction + '-merchant-title'" class="text-xl font-bold text-slate-900">{{ currentAction === 'recover' ? 'Replace lost credentials?' : (currentAction === 'approve' ? 'Approve merchant?' : 'Reject merchant?') }}</h2>
            <p class="mt-2 text-sm text-slate-600 break-words">Confirm this action for <strong>{{ merchant.businessName }}</strong>.</p>
            @if (currentAction === 'approve') {
              <div class="mt-4 space-y-1 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-600">
                <p><strong>Contact:</strong> {{ merchant.contactName }}</p>
                <p class="break-all"><strong>Email:</strong> {{ merchant.email }}</p>
                <p><strong>Phone:</strong> {{ merchant.phoneNumber }}</p>
                <p class="pt-1 font-medium text-emerald-700">Approving will activate this merchant partnership and dispatch temporary sign-in credentials to their email.</p>
              </div>
            }
            @if (currentAction === 'recover') {
              <p class="mt-4 text-sm text-amber-900">This replaces the secret on the existing client. The old secret will stop obtaining new tokens. Already issued tokens keep their normal expiry.</p>
              <label class="mt-4 flex items-center gap-2.5 cursor-pointer text-sm font-medium text-slate-800">
                <input type="checkbox" id="confirm-replacement-checkbox" class="h-4 w-4 shrink-0 rounded border-slate-300 text-[#9b432f] focus:ring-[#9b432f]" [ngModel]="confirmReplacement()" (ngModelChange)="confirmReplacement.set($event)" />
                <span>I confirm replacement of the lost secret.</span>
              </label>
              <p class="mt-2 text-xs text-slate-500">Retry keeps the same recovery reference. If its one-time response was already lost, close this dialog and explicitly confirm a new recovery.</p>
            }
            @if (currentAction === 'reject') {
              <label for="rejection-reason" class="mt-5 block text-sm font-semibold text-slate-700">Rejection reason</label>
              <textarea id="rejection-reason" class="mt-2 min-h-28 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" maxlength="1000" [ngModel]="reason()" (ngModelChange)="reason.set($event)" aria-describedby="rejection-help"></textarea>
              <p id="rejection-help" class="mt-1 text-xs text-slate-500">{{ reason().length }}/1000 characters. A reason is required.</p>
            }
            @if (reasonError()) { <p class="mt-1 text-xs text-rose-600" role="alert">{{ reasonError() }}</p> }
            <div class="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button type="button" class="inline-flex w-full sm:w-auto items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" [disabled]="isSubmitting()" (click)="closeAction()">Cancel</button>
              <button
                type="button"
                id="confirm-merchant-action-btn"
                class="inline-flex w-full sm:w-auto items-center justify-center whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                [class.bg-emerald-600]="currentAction === 'approve'"
                [class.hover:bg-emerald-700]="currentAction === 'approve'"
                [class.bg-rose-600]="currentAction === 'reject'"
                [class.hover:bg-rose-700]="currentAction === 'reject'"
                [class.bg-[#9b432f]]="currentAction === 'recover'"
                [class.hover:bg-[#833724]]="currentAction === 'recover'"
                [disabled]="isSubmitting() || (currentAction === 'recover' && !confirmReplacement())"
                (click)="confirmAction()"
              >
                {{ isSubmitting() ? 'Submitting…' : (currentAction === 'recover' ? 'Replace credentials' : (currentAction === 'approve' ? 'Confirm approval' : 'Confirm rejection')) }}
              </button>
            </div>
          </section>
        </div>
      }
    }
  `,
})
export class MerchantApprovalComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });
  readonly merchantService = inject(MerchantApprovalService);
  readonly listStatus = signal<'PENDING' | 'APPROVED'>('PENDING');
  readonly confirmReplacement = signal(false);
  private replacementKey = '';
  readonly selected = signal<MerchantSummary | null>(null);
  readonly action = signal<Action | null>(null);
  readonly reason = signal('');
  readonly reasonError = signal<string | null>(null);
  readonly isSubmitting = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly handoff = signal<MerchantApiCredentials | null>(null);
  readonly handoffBusinessName = signal('');

  ngOnInit(): void {
    const qParam = this.route?.snapshot?.queryParamMap?.get('status')?.toUpperCase();
    if (qParam === 'APPROVED' || qParam === 'PENDING') {
      this.listStatus.set(qParam);
      this.merchantService.loadMerchants(0, this.merchantService.pageSize(), qParam).subscribe({ error: () => undefined });
    } else {
      this.reload();
    }
  }

  ngOnDestroy(): void {
    this.clearHandoff();
  }

  clearHandoff(): void {
    this.handoff.set(null);
    this.handoffBusinessName.set('');
  }

  reload(): void {
    this.merchantService.refresh().subscribe({ error: () => undefined });
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.merchantService.totalPages()) {
      this.merchantService.loadMerchants(page, this.merchantService.pageSize()).subscribe({ error: () => undefined });
    }
  }

  openApprove(merchant: MerchantSummary): void {
    if (merchant.status !== 'PENDING' || this.isSubmitting() || this.handoff()) return;
    this.selected.set(merchant);
    this.action.set('approve');
    this.reasonError.set(null);
  }

  openReject(merchant: MerchantSummary): void {
    if (merchant.status !== 'PENDING' || this.isSubmitting() || this.handoff()) return;
    this.selected.set(merchant);
    this.action.set('reject');
    this.reason.set('');
    this.reasonError.set(null);
  }

  changeStatus(status: 'PENDING' | 'APPROVED'): void {
    this.listStatus.set(status);
    if (this.router && this.route) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { status },
        queryParamsHandling: 'merge',
      });
    }
    this.merchantService.loadMerchants(0, this.merchantService.pageSize(), status).subscribe({ error: () => undefined });
  }

  openRecover(merchant: MerchantSummary): void {
    if (!merchant.credentialRecoveryAvailable || !['PENDING', 'APPROVED'].includes(merchant.status) || this.isSubmitting() || this.handoff()) return;
    this.selected.set(merchant); this.action.set('recover'); this.reasonError.set(null);
    this.confirmReplacement.set(false); this.replacementKey = crypto.randomUUID();
  }

  closeAction(): void {
    if (!this.isSubmitting()) {
      this.action.set(null);
      this.selected.set(null);
    }
  }

  confirmAction(): void {
    const merchant = this.selected();
    const currentAction = this.action();
    if (!merchant || !currentAction || this.isSubmitting() || (currentAction !== 'recover' && merchant.status !== 'PENDING')) return;
    if (currentAction === 'recover' && !this.confirmReplacement()) { this.reasonError.set('Confirm replacement of the lost secret.'); return; }

    const trimmedReason = this.reason().trim();
    if (currentAction === 'reject' && (trimmedReason.length < 1 || trimmedReason.length > 1000)) {
      this.reasonError.set(trimmedReason.length > 1000 ? 'Enter no more than 1000 characters.' : 'Enter a rejection reason.');
      return;
    }

    this.isSubmitting.set(true);
    this.reasonError.set(null);
    if (currentAction === 'approve' || currentAction === 'recover') {
      const request = currentAction === 'recover' ? this.merchantService.recover(merchant.id, this.replacementKey) : this.merchantService.approve(merchant.id);
      request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (result) => {
          this.handoffBusinessName.set(result.merchant.businessName);
          this.handoff.set({
            merchantId: result.merchant.id,
            status: 'APPROVED',
            clientId: result.clientId,
            clientSecret: result.clientSecret ?? null,
            secretAvailableOnce: !!result.clientSecret,
          });
          this.completeAction(result.merchant);
        },
        error: (error: unknown) => this.failAction(error),
      });
      return;
    }

    this.merchantService.reject(merchant.id, { reason: trimmedReason }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.completeAction(result),
      error: (error: unknown) => this.failAction(error),
    });
  }

  private completeAction(updatedMerchant: MerchantSummary): void {
    this.feedback.set(`${updatedMerchant.businessName} is now ${updatedMerchant.status}.`);
    this.action.set(null);
    this.selected.set(null);
    this.isSubmitting.set(false);
    this.reload();
  }

  private failAction(error: unknown): void {
    this.reasonError.set(this.merchantService.messageFor(error, 'The merchant action could not be completed.'));
    this.isSubmitting.set(false);
    this.reload();
  }
}
