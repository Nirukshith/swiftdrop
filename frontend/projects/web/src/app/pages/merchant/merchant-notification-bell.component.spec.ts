import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { MerchantNotificationBellComponent } from './merchant-notification-bell.component';
import { MerchantNotification, MerchantNotificationsService } from './merchant-notifications.service';

describe('Merchant notification panel', () => {
  let fixture: ComponentFixture<MerchantNotificationBellComponent>;
  let component: MerchantNotificationBellComponent;
  const message: MerchantNotification = {
    id: 'notification-1', title: 'Merchant account updated',
    message: 'A long merchant notification ' + 'reference-'.repeat(40),
    kind: 'info', createdAt: new Date('2026-11-30T10:00:00Z'), read: false,
  };
  let notifications: {
    refresh: jest.Mock; notifications: ReturnType<typeof signal<MerchantNotification[]>>;
    unreadCount: ReturnType<typeof signal<number>>; owner: ReturnType<typeof signal<string>>;
    toast: ReturnType<typeof signal<MerchantNotification | null>>;
    hasLocalActivity: jest.Mock; markAllRead: jest.Mock; clearAll: jest.Mock;
    dismissToast: jest.Mock; markRead: jest.Mock; claimCredential: jest.Mock;
    holdCredentialClaim: jest.Mock; clearCredentialClaim: jest.Mock;
  };

  beforeEach(async () => {
    notifications = {
      refresh: jest.fn(), notifications: signal([message]), unreadCount: signal(1), owner: signal('merchant-a'),
      toast: signal(null), hasLocalActivity: jest.fn().mockReturnValue(true), markAllRead: jest.fn(),
      clearAll: jest.fn(), dismissToast: jest.fn(), markRead: jest.fn(),
      holdCredentialClaim: jest.fn(), clearCredentialClaim: jest.fn(),
      claimCredential: jest.fn().mockReturnValue(of({ clientId: 'test-client', clientSecret: 'test-one-time-secret' })),
    };
    await TestBed.configureTestingModule({
      imports: [MerchantNotificationBellComponent],
      providers: [{ provide: MerchantNotificationsService, useValue: notifications }],
    }).compileComponents();
    fixture = TestBed.createComponent(MerchantNotificationBellComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('keeps the complete notification available and provides an explicit close control', () => {
    fixture.nativeElement.querySelector('#merchant-notification-bell-btn').click();
    fixture.detectChanges();
    const panel: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(panel.textContent).toContain(message.message);
    expect(fixture.nativeElement.querySelector('#merchant-notification-bell-btn').getAttribute('aria-expanded')).toBe('true');
    panel.querySelector<HTMLButtonElement>('[aria-label="Close notifications"]')!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#merchant-notification-dropdown')).toBeNull();
    expect(notifications.markAllRead).not.toHaveBeenCalled();
    expect(notifications.markRead).not.toHaveBeenCalled();
  });

  it('closes on Escape without changing read state or dismissing a one-time credential', () => {
    component.openItem({ ...message, type: 'CREDENTIALS_REPLACED', credentialAvailable: true });
    component.toggle();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(component.open()).toBe(false);
    const dialog = fixture.nativeElement.querySelector('[aria-labelledby="merchant-secret-title"]') as HTMLElement;
    expect(dialog.textContent).not.toContain('test-one-time-secret');
    dialog.querySelector<HTMLButtonElement>('[aria-label="Show client secret"]')!.click();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('test-one-time-secret');
    expect(notifications.markRead).not.toHaveBeenCalled();
    component.dismissCredentials();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('test-one-time-secret');
  });

  it('retains mark-all-read and toast dismissal actions', () => {
    component.toggle();
    notifications.toast.set(message);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('#merchant-notification-mark-all').click();
    fixture.nativeElement.querySelector('[aria-label="Dismiss notification"]').click();
    expect(notifications.markAllRead).toHaveBeenCalledTimes(1);
    expect(notifications.dismissToast).toHaveBeenCalledTimes(1);
  });
});
