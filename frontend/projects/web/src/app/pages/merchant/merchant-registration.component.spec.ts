import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { MerchantOnboardingService } from './merchant-onboarding.service';
import { MerchantRegistrationComponent } from './merchant-registration.component';

describe('MerchantRegistrationComponent', () => {
  let fixture: ComponentFixture<MerchantRegistrationComponent>;
  let component: MerchantRegistrationComponent;
  let onboardingService: { register: jest.Mock };

  beforeEach(async () => {
    onboardingService = { register: jest.fn() };
    await TestBed.configureTestingModule({
      imports: [MerchantRegistrationComponent],
      providers: [
        provideRouter([]),
        { provide: MerchantOnboardingService, useValue: onboardingService },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(MerchantRegistrationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('requires contract fields and validates the phone format', () => {
    expect(component.form.invalid).toBe(true);
    component.form.setValue({
      businessName: 'North Star Stores',
      contactName: 'Asha Perera',
      email: 'asha@example.test',
      phoneNumber: 'invalid',
      businessRegistrationNumber: '',
    });
    expect(component.form.invalid).toBe(true);
    expect(component.form.get('businessRegistrationNumber')?.hasError('required')).toBe(true);
    expect(onboardingService.register).not.toHaveBeenCalled();
  });

  it('submits the merchant registration and shows pending approval', () => {
    onboardingService.register.mockReturnValue(of({
      id: 'merchant-1',
      businessName: 'North Star Stores',
      contactName: 'Asha Perera',
      email: 'asha@example.test',
      phoneNumber: '0771234567',
      businessRegistrationNumber: 'PV-123456',
      status: 'PENDING',
      createdAt: '2026-10-28T00:00:00Z',
      message: 'Registration submitted for administrator review.',
    }));
    component.form.setValue({
      businessName: 'North Star Stores',
      contactName: 'Asha Perera',
      email: 'asha@example.test',
      phoneNumber: '0771234567',
      businessRegistrationNumber: 'PV-123456',
    });

    component.submit();
    fixture.detectChanges();

    expect(onboardingService.register).toHaveBeenCalledWith({
      businessName: 'North Star Stores',
      contactName: 'Asha Perera',
      email: 'asha@example.test',
      phoneNumber: '0771234567',
      businessRegistrationNumber: 'PV-123456',
    });
    expect(fixture.nativeElement.textContent).toContain('Status:');
    const badge = fixture.nativeElement.querySelector('ui-status-badge');
    expect(badge).toBeTruthy();
    expect(badge.textContent).toContain('PENDING');
    // Approval emails a temporary password; the merchant then sets their own at first sign-in.
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('our admin team reviews your application');
    expect(text).toContain('temporary password');
    expect(text).toContain('choose your own password');
    expect(text).not.toContain('24 hours');
    expect(text).not.toContain('discounted volume rates');
    expect(fixture.nativeElement.querySelector('a[href="/forgot-password"]')).toBeNull();
    const signIn = fixture.nativeElement.querySelector('ui-button[ng-reflect-router-link], ui-button');
    expect(signIn?.textContent).toContain('Go to merchant sign-in');
  });

  it('shows a duplicate email message for a registration conflict', () => {
    onboardingService.register.mockReturnValue(throwError(() => ({ status: 409 })));
    component.form.setValue({
      businessName: 'North Star Stores',
      contactName: 'Asha Perera',
      email: 'asha@example.test',
      phoneNumber: '0771234567',
      businessRegistrationNumber: 'PV-123456',
    });

    component.submit();
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('already registered');
  });

  it('renders inside the shared sign-up layout with UI kit inputs and submit button', () => {
    const shell = fixture.nativeElement.querySelector('lib-auth-shell');
    expect(shell).toBeTruthy();
    expect(shell.querySelector('.auth-card h2')?.textContent).toContain('Register your business');
    expect(shell.querySelector('.nav-pill')?.textContent?.trim()).toBe('Join as Merchant');
    const steps = Array.from(shell.querySelectorAll('.hero-steps li')).map((li) => (li as HTMLElement).textContent?.trim());
    expect(steps.length).toBe(4);
    expect(steps[2]).toContain('temporary password');

    const inputs = fixture.nativeElement.querySelectorAll('ui-input');
    expect(inputs.length).toBe(5);

    const submitBtn = fixture.nativeElement.querySelector('ui-button[type="submit"]');
    expect(submitBtn).toBeTruthy();
  });

  it('renders Customer, Merchant, and Sign In in top bar navigation', () => {
    const navLinks = fixture.nativeElement.querySelectorAll('.nav-links a');
    expect(navLinks.length).toBe(3);
    expect(navLinks[0].textContent.trim()).toBe('Join as Customer');
    expect(navLinks[1].textContent.trim()).toBe('Join as Merchant');
    expect(fixture.nativeElement.querySelectorAll('.said-chip').length).toBe(0);
    expect(fixture.nativeElement.querySelector('.store-badge')).toBeNull();
    expect(navLinks[2].textContent.trim()).toBe('Sign In');
  });
});
