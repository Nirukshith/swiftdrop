import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CustomerComponent } from './customer.component';
import { CustomerSidebarExpansionState } from './customer/customer-sidebar.component';
import { CustomerAddress, CustomerParcel, District, QuoteResponse, SRI_LANKA_DISTRICTS } from './customer/customer.model';
import { CustomerService } from './customer/customer.service';
import { CustomerToastService } from './customer/customer-toast.service';
import { ReceiptService } from './tracking/receipt.service';

describe('CustomerComponent', () => {
  let component: CustomerComponent;
  let fixture: ComponentFixture<CustomerComponent>;
  let customerService: CustomerService;

  const mockQuote: QuoteResponse = {
    currency: 'LKR',
    totalFee: 850.0,
    breakdown: {
      dropoffZoneBaseFee: 350.0,
      weightBandCharge: 250.0,
      sizeCharge: 250.0,
    },
    pickupZone: 'Western',
    dropoffZone: 'Central',
  };

  const mockCreatedParcel: CustomerParcel = {
    id: 'pcl-real-uuid-1234',
    trackingNumber: 'SD-20261105-H7K9N2',
    status: 'CREATED',
    pickupAddress: {
      line1: '142 Havelock Road',
      city: 'Colombo 05',
      district: 'Colombo',
      postalCode: '00500',
    },
    dropoffAddress: {
      line1: '88 Kandy Road',
      city: 'Kadugannawa',
      district: 'Kandy',
      postalCode: '20300',
    },
    weightKg: 2.5,
    size: 'MEDIUM',
    fee: 850.0,
    attemptCount: 0,
    recipientName: 'Kamal Silva',
    recipientPhone: '+94771234567',
    notes: 'Please ring bell',
    createdAt: new Date().toISOString(),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CustomerComponent],
      providers: [
        CustomerService,
        provideRouter([{ path: 'customer', component: CustomerComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerComponent);
    component = fixture.componentInstance;
    customerService = TestBed.inject(CustomerService);

    const addresses: CustomerAddress[] = [{
      id: 'address-1',
      customerId: 'customer-1',
      label: 'Home',
      line1: '142 Havelock Road',
      line2: null,
      city: 'Colombo 05',
      district: 'Colombo',
      postalCode: '00500',
      isDefault: true,
    }];
    const deliveredParcel = { ...mockCreatedParcel, id: 'delivered-1', status: 'DELIVERED' as const };
    const parcels = [mockCreatedParcel, deliveredParcel];
    jest.spyOn(customerService, 'listAddresses').mockImplementation(() => of([...addresses]));
    jest.spyOn(customerService, 'listServedDistricts').mockReturnValue(of([...SRI_LANKA_DISTRICTS]));
    jest.spyOn(customerService, 'listParcels').mockImplementation((status) =>
      of({
        content: status === 'DELIVERED' ? [deliveredParcel] : [...parcels],
        totalElements: status === 'DELIVERED' ? 1 : parcels.length,
        totalPages: 1,
        page: 0,
        size: 20,
      })
    );
    jest.spyOn(customerService, 'createAddress').mockImplementation((request) => {
      const saved = { ...request, id: 'address-new', customerId: 'customer-1' };
      addresses.push(saved);
      return of(saved);
    });
    jest.spyOn(customerService, 'setDefaultAddress').mockReturnValue(of(addresses[0]));
    jest.spyOn(customerService, 'deleteAddress').mockImplementation((id) => {
      const index = addresses.findIndex((address) => address.id === id);
      addresses.splice(index, 1);
      return of(undefined);
    });
    jest.spyOn(customerService, 'cancelParcel').mockImplementation((id) => {
      const index = parcels.findIndex((parcel) => parcel.id === id);
      const cancelled = { ...parcels[index], status: 'CANCELLED' as const };
      parcels[index] = cancelled;
      return of(cancelled);
    });

    // Spy on getFeeQuote and createParcel by default
    jest.spyOn(customerService, 'getFeeQuote').mockReturnValue(of(mockQuote));
    jest.spyOn(customerService, 'createParcel').mockReturnValue(of(mockCreatedParcel));

    fixture.detectChanges();
  });

  /** What a customer types into the booking wizard (it opens empty). */
  function fillBookingForm(): void {
    component.wizardData.pickupAddress = {
      line1: '142 Havelock Road', line2: 'Apt 4B', city: 'Colombo 05', district: 'Colombo', postalCode: '00500',
    };
    component.wizardData.dropoffAddress = {
      line1: '88 Kandy Road', line2: null, city: 'Kadugannawa', district: 'Kandy', postalCode: '20300',
    };
    component.wizardData.weightKg = 2.5;
    component.wizardData.size = 'MEDIUM';
    component.wizardData.recipientName = 'Kamal Silva';
    component.wizardData.recipientPhone = '+94771234567';
    component.wizardData.notes = 'Please ring bell';
  }

  it('should create the customer component', () => {
    expect(component).toBeTruthy();
  });

  it('should load initial parcels and addresses', fakeAsync(() => {
    tick(100);
    expect(component.parcels().length).toBeGreaterThan(0);
    expect(component.addresses().length).toBeGreaterThan(0);
    expect(component.districts()).toEqual(SRI_LANKA_DISTRICTS);
  }));

  it('limits booking and quick-fill addresses to served districts', () => {
    const servedDistricts: District[] = ['Colombo', 'Galle'];
    (customerService.listServedDistricts as jest.Mock).mockReturnValue(of(servedDistricts));
    component.loadServedDistricts();
    component.startNewDelivery();
    fixture.detectChanges();

    const pickupDistrict = fixture.nativeElement.querySelector('#pickup-district') as HTMLSelectElement;
    expect(Array.from(pickupDistrict.options).map((option) => option.value)).toEqual(['', 'Colombo', 'Galle']);

    component.districts.set(servedDistricts);
    fillBookingForm();
    expect(component.isStep1Valid()).toBe(false);
    expect(component.serviceableAddresses().map((address) => address.district)).toEqual(['Colombo']);
  });

  it('fails closed and shows a retry action when served districts cannot be loaded', () => {
    (customerService.listServedDistricts as jest.Mock).mockReturnValue(
      throwError(() => new Error('zone service unavailable'))
    );
    component.loadServedDistricts();
    component.startNewDelivery();
    fixture.detectChanges();

    expect(component.districts()).toEqual([]);
    expect(component.isStep1Valid()).toBe(false);
    expect(fixture.nativeElement.querySelector('#served-districts-error')?.textContent).toContain(
      'zone service unavailable'
    );
    const pickupDistrict = fixture.nativeElement.querySelector('#pickup-district') as HTMLSelectElement;
    expect(pickupDistrict.options).toHaveLength(1);
  });

  it('should switch tabs between deliveries, wizard, and addresses', () => {
    expect(component.activeTab()).toBe('deliveries');

    component.activeTab.set('wizard');
    expect(component.activeTab()).toBe('wizard');

    component.activeTab.set('addresses');
    expect(component.activeTab()).toBe('addresses');
  });

  it('should filter parcels by status', fakeAsync(() => {
    component.selectedStatusFilter.set('DELIVERED');
    component.loadParcels();
    tick(100);

    expect(component.parcels().every((p) => p.status === 'DELIVERED')).toBe(true);
  }));

  it('should retain parcel pagination and request the selected page', fakeAsync(() => {
    const listParcels = customerService.listParcels as jest.Mock;
    listParcels.mockImplementation((status: string | undefined, page = 0) => of({
      content: page === 0 ? [mockCreatedParcel] : [],
      totalElements: 21,
      totalPages: 2,
      page,
      size: 20,
    }));

    component.loadParcels();
    tick(100);
    expect(component.parcelPage().totalElements).toBe(21);
    expect(component.parcelPage().totalPages).toBe(2);

    component.changeParcelPage(1);
    tick(100);
    expect(listParcels).toHaveBeenLastCalledWith(undefined, 1, 10);
    expect(component.parcelPage().page).toBe(1);
    expect(component.parcels()).toEqual([]);
  }));

  it('shows numbered pagination instead of "Show all" under recent deliveries', fakeAsync(() => {
    const listParcels = customerService.listParcels as jest.Mock;
    listParcels.mockImplementation((status: string | undefined, page = 0, size = 10) => of({
      content: page === 0 ? Array.from({ length: 10 }, (_, i) => ({ ...mockCreatedParcel, id: `p${i}` })) : [mockCreatedParcel],
      totalElements: 11,
      totalPages: 2,
      page,
      size,
    }));
    component.loadParcels();
    tick(100);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).not.toContain('Show all');
    expect(root.querySelector('#recent-deliveries-range')?.textContent?.replace(/\s+/g, ' ')).toContain('Showing 1–10 of 11 deliveries');
    expect((root.querySelector('#parcel-page-prev') as HTMLButtonElement).disabled).toBe(true);
    expect(root.querySelector('#parcel-page-1')?.getAttribute('aria-current')).toBe('page');

    (root.querySelector('#parcel-page-2') as HTMLButtonElement).click();
    tick(100);
    fixture.detectChanges();
    expect(listParcels).toHaveBeenLastCalledWith(undefined, 1, 10);
    expect(root.querySelector('#recent-deliveries-range')?.textContent?.replace(/\s+/g, ' ')).toContain('Showing 11–11 of 11');
    expect((root.querySelector('#parcel-page-next') as HTMLButtonElement).disabled).toBe(true);
  }));

  describe('history status filter dropdown', () => {
    const root = () => fixture.nativeElement as HTMLElement;
    const openMenu = () => {
      root().querySelector<HTMLButtonElement>('#status-filter-btn')!.click();
      fixture.detectChanges();
    };

    it('shows only the current choice until the dropdown is opened', () => {
      fixture.detectChanges();

      expect(root().querySelector('#status-filter-btn')!.textContent).toContain('All');
      expect(root().querySelector('#status-filter-menu')).toBeNull();

      openMenu();

      const options = Array.from(root().querySelectorAll('#status-filter-menu [role="option"]')).map((o) => o.textContent!.trim());
      expect(options).toEqual(['All', 'Created', 'In Transit', 'Delivered']);
      expect(root().querySelector('#status-filter-btn')!.getAttribute('aria-expanded')).toBe('true');
      expect(root().querySelector('#status-filter-option-ALL')!.getAttribute('aria-selected')).toBe('true');
    });

    it('picking a status filters from page 1, keeps the dates, closes the menu and relabels the button', fakeAsync(() => {
      const listParcels = customerService.listParcels as jest.Mock;
      component.selectedParcelPage.set(1);
      component.dateFrom.set('2026-11-01');
      fixture.detectChanges();
      openMenu();

      root().querySelector<HTMLButtonElement>('#status-filter-option-DELIVERED')!.click();
      tick(100);
      fixture.detectChanges();

      expect(listParcels).toHaveBeenLastCalledWith('DELIVERED', 0, 10, { from: '2026-11-01' });
      expect(root().querySelector('#status-filter-menu')).toBeNull();
      expect(root().querySelector('#status-filter-btn')!.textContent).toContain('Delivered');
    }));

    it('choosing All clears the status filter', fakeAsync(() => {
      const listParcels = customerService.listParcels as jest.Mock;
      component.selectedStatusFilter.set('CREATED');
      fixture.detectChanges();
      openMenu();

      root().querySelector<HTMLButtonElement>('#status-filter-option-ALL')!.click();
      tick(100);

      expect(component.selectedStatusFilter()).toBeNull();
      expect(listParcels).toHaveBeenLastCalledWith(undefined, 0, 10);
    }));

    it('closes on an outside click and on Escape without changing the filter', () => {
      fixture.detectChanges();
      openMenu();
      document.body.click();
      fixture.detectChanges();
      expect(root().querySelector('#status-filter-menu')).toBeNull();

      openMenu();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(root().querySelector('#status-filter-menu')).toBeNull();
      expect(component.selectedStatusFilter()).toBeNull();
    });
  });

  describe('history receipt download', () => {
    const root = () => fixture.nativeElement as HTMLElement;

    it('shows a Download receipt button only on DELIVERED rows', fakeAsync(() => {
      component.loadParcels();
      tick(100);
      fixture.detectChanges();

      const buttons = root().querySelectorAll('app-receipt-button.history-receipt');
      expect(buttons.length).toBe(1);
      expect(buttons[0].getAttribute('data-parcel-id')).toBe('delivered-1');
      expect(buttons[0].textContent).toContain('Download receipt');
    }));

    it('downloads the receipt for that parcel without opening its details', fakeAsync(() => {
      const receipts = TestBed.inject(ReceiptService);
      const download = jest.spyOn(receipts, 'download').mockReturnValue(of('receipt.pdf'));
      const viewDetails = jest.spyOn(component, 'viewParcelDetails');
      component.loadParcels();
      tick(100);
      fixture.detectChanges();

      root().querySelector<HTMLElement>('app-receipt-button.history-receipt [data-testid="receipt-button"] button')!.click();
      tick(100);

      expect(download).toHaveBeenCalledWith('delivered-1');
      expect(viewDetails).not.toHaveBeenCalled();
    }));
  });

  describe('history date filter', () => {
    const root = () => fixture.nativeElement as HTMLElement;
    const pick = (id: string, value: string) => {
      const input = root().querySelector<HTMLInputElement>(id)!;
      input.value = value;
      input.dispatchEvent(new Event('change'));
    };

    it('reloads the table from the first page with the picked booking dates', fakeAsync(() => {
      const listParcels = customerService.listParcels as jest.Mock;
      component.selectedParcelPage.set(1);
      fixture.detectChanges();

      pick('#history-date-from', '2026-11-01');
      tick(100);
      expect(listParcels).toHaveBeenLastCalledWith(undefined, 0, 10, { from: '2026-11-01' });

      pick('#history-date-to', '2026-11-15');
      tick(100);
      expect(listParcels).toHaveBeenLastCalledWith(undefined, 0, 10, { from: '2026-11-01', to: '2026-11-15' });
      expect(component.selectedParcelPage()).toBe(0);
    }));

    it('combines the date range with the status filter', fakeAsync(() => {
      const listParcels = customerService.listParcels as jest.Mock;
      component.selectedStatusFilter.set('DELIVERED');
      fixture.detectChanges();

      pick('#history-date-to', '2026-11-15');
      tick(100);

      expect(listParcels).toHaveBeenLastCalledWith('DELIVERED', 0, 10, { to: '2026-11-15' });
    }));

    it('Clear dates removes the range and reloads all deliveries', fakeAsync(() => {
      const listParcels = customerService.listParcels as jest.Mock;
      fixture.detectChanges();
      expect(root().querySelector('#history-date-clear')).toBeNull();

      pick('#history-date-from', '2026-11-01');
      tick(100);
      fixture.detectChanges();
      root().querySelector<HTMLButtonElement>('#history-date-clear')!.click();
      tick(100);
      fixture.detectChanges();

      expect(component.dateFrom()).toBe('');
      expect(listParcels).toHaveBeenLastCalledWith(undefined, 0, 10);
      expect(root().querySelector('#history-date-clear')).toBeNull();
    }));

    it('shows an error and does not reload when From is typed after To', fakeAsync(() => {
      const listParcels = customerService.listParcels as jest.Mock;
      fixture.detectChanges();
      pick('#history-date-to', '2026-11-01');
      tick(100);
      const callsBefore = listParcels.mock.calls.length;

      pick('#history-date-from', '2026-11-20');
      tick(100);
      fixture.detectChanges();

      expect(listParcels.mock.calls.length).toBe(callsBefore);
      expect(root().querySelector('#history-date-error')?.textContent).toContain('must be on or before');
    }));

    it('says no deliveries match when a date range returns nothing', fakeAsync(() => {
      (customerService.listParcels as jest.Mock).mockReturnValue(
        of({ content: [], totalElements: 0, totalPages: 0, page: 0, size: 10 })
      );
      fixture.detectChanges();

      pick('#history-date-from', '2030-01-01');
      tick(100);
      fixture.detectChanges();

      expect(root().querySelector('#history-empty-date')?.textContent).toContain('No deliveries in this date range');
    }));

    it('limits each picker so From cannot be after To', () => {
      component.dateFrom.set('2026-11-01');
      component.dateTo.set('2026-11-15');
      fixture.detectChanges();

      expect(root().querySelector('#history-date-from')!.getAttribute('max')).toBe('2026-11-15');
      expect(root().querySelector('#history-date-to')!.getAttribute('min')).toBe('2026-11-01');
    });
  });

  it('collapses long page lists with gaps', () => {
    component.parcelPage.set({ content: [], totalElements: 200, totalPages: 20, page: 9, size: 10 });
    expect(component.pageNumbers()).toEqual([0, null, 8, 9, 10, null, 19]);
  });

  it('should navigate through wizard steps with validation and real fee quote integration', fakeAsync(() => {
    component.startNewDelivery();
    expect(component.wizardStep()).toBe(1);
    expect(component.isStep1Valid()).toBe(false);
    fillBookingForm();
    expect(component.isStep1Valid()).toBe(true);

    component.goToStep(2);
    expect(component.wizardStep()).toBe(2);
    expect(component.isStep2Valid()).toBe(true);

    component.goToStep(3);
    expect(component.wizardStep()).toBe(3);
    tick(50);

    expect(customerService.getFeeQuote).toHaveBeenCalledWith('Colombo', 'Kandy', 2.5, 'MEDIUM');
    expect(component.feePreview()).toBeTruthy();
    expect(component.feePreview()?.totalFee).toBe(850.0);
    expect(component.feePreview()?.breakdown.dropoffZoneBaseFee).toBe(350.0);
    expect(component.feePreview()?.currency).toBe('LKR');

    // Update wizard inputs and verify fee quote re-calculates
    component.wizardData.pickupAddress.district = 'Colombo';
    component.wizardData.dropoffAddress.district = 'Galle';
    component.wizardData.size = 'LARGE';
    component.wizardData.weightKg = 4.0;
    component.updateFeePreview();
    tick(50);

    expect(customerService.getFeeQuote).toHaveBeenCalledWith('Colombo', 'Galle', 4.0, 'LARGE');
  }));

  it('should handle fee quote failure with error state and retry option', fakeAsync(() => {
    jest.spyOn(customerService, 'getFeeQuote').mockReturnValue(
      throwError(() => ({ error: { message: 'Pickup district is not served' }, status: 422 }))
    );
    fillBookingForm();

    component.updateFeePreview();
    tick(50);

    expect(component.feePreview()).toBeNull();
    expect(component.isLoadingQuote()).toBe(false);
    expect(component.quoteError()).toContain('Pickup district is not served');

    // Retrying with valid mock quote recovers from error
    jest.spyOn(customerService, 'getFeeQuote').mockReturnValue(of(mockQuote));
    component.updateFeePreview();
    tick(50);

    expect(component.feePreview()).toBeTruthy();
    expect(component.quoteError()).toBeNull();
  }));

  it('shows why the parcel cannot be delivered and offers to change addresses (422)', fakeAsync(() => {
    const reason = "SwiftDrop doesn't deliver to Mullaitivu yet. Please choose a different drop-off district.";
    jest.spyOn(customerService, 'getFeeQuote').mockReturnValue(
      throwError(() => ({ error: { code: 'DROPOFF_DISTRICT_NOT_SERVED', message: reason }, status: 422 }))
    );
    component.startNewDelivery();
    fillBookingForm();
    component.goToStep(2);
    component.goToStep(3);
    tick(50);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(component.quoteErrorUnserved()).toBe(true);
    expect(el.querySelector('#quote-error-title')!.textContent).toContain("We can't deliver this parcel");
    expect(el.querySelector('#quote-error-message')!.textContent).toContain(reason);
    expect(el.textContent).not.toContain('Parcel not found');
    expect(el.querySelector('#retry-quote-btn')).toBeNull();

    el.querySelector<HTMLButtonElement>('#change-addresses-btn')!.click();
    expect(component.wizardStep()).toBe(1);
  }));

  it('keeps the retry option for temporary quote failures (503)', fakeAsync(() => {
    jest.spyOn(customerService, 'getFeeQuote').mockReturnValue(
      throwError(() => ({ error: { message: "Delivery pricing isn't set up right now. Please try again later." }, status: 503 }))
    );
    component.startNewDelivery();
    fillBookingForm();
    component.goToStep(2);
    component.goToStep(3);
    tick(50);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(component.quoteErrorUnserved()).toBe(false);
    expect(el.querySelector('#quote-error-title')!.textContent).toContain('Quote Calculation Notice');
    expect(el.querySelector('#retry-quote-btn')).not.toBeNull();
    expect(el.querySelector('#change-addresses-btn')).toBeNull();
  }));

  it('should quick-fill address from address book in wizard', fakeAsync(() => {
    tick(100);
    const firstAddr = component.addresses()[0];
    component.selectSavedAddress('pickup', firstAddr.id);

    expect(component.wizardData.pickupAddress.line1).toBe(firstAddr.line1);
    expect(component.wizardData.pickupAddress.district).toBe(firstAddr.district);
  }));

  describe('booking form starts empty', () => {
    function openWizard(): HTMLElement {
      component.startNewDelivery();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('opens with no addresses, parcel or recipient details filled in', () => {
      component.startNewDelivery();
      const form = component.wizardData;

      for (const address of [form.pickupAddress, form.dropoffAddress]) {
        expect(address.line1).toBe('');
        expect(address.line2).toBeNull();
        expect(address.city).toBe('');
        expect(address.district).toBe('');
        expect(address.postalCode).toBe('');
      }
      expect(form.weightKg).toBe(0);
      expect(form.size).toBeNull();
      expect(form.recipientName).toBe('');
      expect(form.recipientPhone).toBe('');
      expect(form.notes).toBeNull();
    });

    it('shows empty inputs and a "Select district" placeholder, and blocks Continue', async () => {
      const el = openWizard();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(el.querySelector<HTMLInputElement>('#pickup-line1')!.value).toBe('');
      expect(el.querySelector<HTMLInputElement>('#dropoff-line1')!.value).toBe('');
      for (const id of ['#pickup-district', '#dropoff-district']) {
        const select = el.querySelector<HTMLSelectElement>(id)!;
        expect(select.options[select.selectedIndex].textContent!.trim()).toBe('Select district');
      }
      expect(el.querySelector<HTMLButtonElement>('#wizard-step1-next')!.disabled).toBe(true);
      expect(el.textContent).not.toContain('Kamal Silva');
    });

    it('asks for a weight and blocks the review step until size, weight and recipient are given', async () => {
      component.startNewDelivery();
      component.goToStep(2);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('#weight-label')!.textContent!.trim()).toBe('Choose weight');
      expect(el.querySelector<HTMLInputElement>('#recipient-name')!.value).toBe('');
      expect(el.querySelector<HTMLInputElement>('#recipient-phone')!.value).toBe('');
      expect(el.querySelector<HTMLButtonElement>('#wizard-step2-next')!.disabled).toBe(true);
      expect(component.isStep2Valid()).toBe(false);

      fillBookingForm();
      expect(component.isStep2Valid()).toBe(true);
    });

    it.each([
      ['local-only number', '0771234567'],
      ['non-mobile prefix', '+94112345678'],
      ['short number', '+9477123456'],
      ['non-numeric characters', '+9477123456a'],
    ])('rejects an invalid recipient mobile phone (%s)', (_description, phone) => {
      fillBookingForm();
      component.wizardData.recipientPhone = phone;
      component.feePreview.set(mockQuote);

      expect(component.isStep2Valid()).toBe(false);
      component.submitDeliveryOrder();
      expect(customerService.createParcel).not.toHaveBeenCalled();
    });

    it('shows an accessible error for an invalid recipient mobile phone', () => {
      component.startNewDelivery();
      component.goToStep(2);
      fixture.detectChanges();

      component.wizardData.recipientPhone = '0771234567';
      component.recipientPhoneTouched.set(true);
      const el = fixture.nativeElement as HTMLElement;
      const phoneInput = el.querySelector<HTMLInputElement>('#recipient-phone')!;
      fixture.detectChanges();

      expect(phoneInput.getAttribute('aria-invalid')).toBe('true');
      expect(el.querySelector('#recipient-phone-error')?.textContent).toContain(
        'Enter a Sri Lankan mobile number in +947XXXXXXXX format.'
      );
      expect(el.querySelector<HTMLButtonElement>('#wizard-step2-next')!.disabled).toBe(true);
    });

    it('does not ask for a fee quote before the customer has chosen anything', () => {
      (customerService.getFeeQuote as jest.Mock).mockClear();
      component.startNewDelivery();
      expect(customerService.getFeeQuote).not.toHaveBeenCalled();
      expect(component.feePreview()).toBeNull();
    });

    it('clears the previous parcel when the customer books another delivery', fakeAsync(() => {
      component.startNewDelivery();
      fillBookingForm();
      component.goToStep(3);
      component.goToStep(4);
      tick(50);
      component.submitDeliveryOrder();
      tick(200);
      expect(component.orderConfirmed()).toBe(true);

      component.startNewDelivery();

      expect(component.orderConfirmed()).toBe(false);
      expect(component.wizardStep()).toBe(1);
      expect(component.feePreview()).toBeNull();
      expect(component.wizardData.pickupAddress.line1).toBe('');
      expect(component.wizardData.dropoffAddress.district).toBe('');
      expect(component.wizardData.recipientName).toBe('');
      expect(component.wizardData.size).toBeNull();
      expect(component.isStep1Valid()).toBe(false);
    }));

    it('still quick-fills an empty form from the address book', fakeAsync(() => {
      tick(100);
      component.startNewDelivery();
      component.selectSavedAddress('dropoff', 'address-1');

      expect(component.wizardData.dropoffAddress.line1).toBe('142 Havelock Road');
      expect(component.wizardData.dropoffAddress.district).toBe('Colombo');
      expect(component.wizardData.pickupAddress.line1).toBe('');
    }));
  });

  it('should submit delivery order and receive confirmed tracking number and id', fakeAsync(() => {
    component.startNewDelivery();
    fillBookingForm();
    // The review step (3) fetches the fee quote the order is booked with.
    component.goToStep(3);
    component.goToStep(4);
    tick(50);

    expect(component.orderConfirmed()).toBe(false);
    component.submitDeliveryOrder();
    tick(200);

    expect(customerService.createParcel).toHaveBeenCalledWith(component.wizardData);
    expect(component.orderConfirmed()).toBe(true);
    expect(component.confirmedParcel()).toBeTruthy();
    expect(component.confirmedParcel()?.id).toBe('pcl-real-uuid-1234');
    expect(component.confirmedParcel()?.trackingNumber).toBe('SD-20261105-H7K9N2');
    expect(component.notification()).toContain('booked successfully');
    // The confirmation step already shows the booking, so no toast pops up.
    expect(TestBed.inject(CustomerToastService).toasts()).toHaveLength(0);
    expect(component.notification()).toContain('SD-20261105-H7K9N2');
  }));

  it('should handle parcel creation failure gracefully', fakeAsync(() => {
    jest.spyOn(customerService, 'createParcel').mockReturnValue(
      throwError(() => ({ error: { message: 'Validation failed on server' }, status: 400 }))
    );

    component.startNewDelivery();
    fillBookingForm();
    // The review step (3) fetches the fee quote the order is booked with.
    component.goToStep(3);
    component.goToStep(4);
    tick(50);

    component.submitDeliveryOrder();
    tick(50);

    expect(component.orderConfirmed()).toBe(false);
    expect(component.isSubmitting()).toBe(false);
    expect(component.notification()).toContain('Validation failed on server');
  }));

  it('should cancel a CREATED parcel', fakeAsync(() => {
    tick(100);
    const createdParcel = component.parcels().find((p) => p.status === 'CREATED');
    if (createdParcel) {
      component.cancelParcel(createdParcel.id);
      tick(100);

      const target = component.parcels().find((p) => p.id === createdParcel.id);
      expect(target?.status).toBe('CANCELLED');
      expect(component.notification()).toContain('cancelled');
    }
  }));

  it('should open and dismiss cancel confirmation modal', fakeAsync(() => {
    tick(100);
    const createdParcel = component.parcels().find((p) => p.status === 'CREATED');
    expect(createdParcel).toBeTruthy();
    if (createdParcel) {
      component.openCancelModal(createdParcel);
      expect(component.parcelToCancel()).toEqual(createdParcel);

      fixture.detectChanges();
      const modalTracking = fixture.nativeElement.querySelector('[data-testid="cancel-modal-tracking-number"]');
      expect(modalTracking?.textContent).toContain(createdParcel.trackingNumber);

      component.closeCancelModal();
      expect(component.parcelToCancel()).toBeNull();
    }
  }));

  it('should cancel parcel upon confirmation in modal', fakeAsync(() => {
    tick(100);
    const createdParcel = component.parcels().find((p) => p.status === 'CREATED');
    expect(createdParcel).toBeTruthy();
    if (createdParcel) {
      component.openCancelModal(createdParcel);
      component.cancellationReason = 'Customer changed mind';
      component.confirmCancelParcel();
      tick(100);

      expect(component.parcelToCancel()).toBeNull();
      const target = component.parcels().find((p) => p.id === createdParcel.id);
      expect(target?.status).toBe('CANCELLED');
      expect(component.notification()).toContain('cancelled');
    }
  }));

  it('should open address modal from deliveries page Add Address button', () => {
    component.activeTab.set('deliveries');
    fixture.detectChanges();
    const btn = fixture.nativeElement.querySelector('#hero-add-address-btn') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    btn.click();
    expect(component.showAddressModal()).toBe(true);
  });

  it('should add a new address to address book', fakeAsync(() => {
    component.openAddressModal();
    expect(component.showAddressModal()).toBe(true);

    component.newAddressForm = {
      label: 'Beach Villa',
      line1: '40 Galle Road',
      line2: '',
      city: 'Bentota',
      district: 'Galle',
      postalCode: '80500',
      isDefault: false,
    };

    expect(component.isAddressFormValid()).toBe(true);
    component.saveNewAddress();
    tick(100);

    expect(component.showAddressModal()).toBe(false);
    expect(component.addresses().some((a) => a.label === 'Beach Villa')).toBe(true);
    expect(component.notification()).toContain('Beach Villa');
  }));

  it('should set an address as default', fakeAsync(() => {
    tick(100);
    component.setDefaultAddress('address-1');
    tick(100);

    expect(component.notification()).toContain('default address');
  }));

  it('should delete an address from address book', fakeAsync(() => {
    tick(100);
    const countBefore = component.addresses().length;
    const target = component.addresses()[0];

    component.deleteAddress(target.id);
    tick(100);

    expect(component.addresses().length).toBe(countBefore - 1);
    expect(component.addresses().some((a) => a.id === target.id)).toBe(false);
  }));

  it('should execute signOut without error', () => {
    expect(() => component.signOut()).not.toThrow();
  });

  describe('active deliveries summary', () => {
    const summaryText = () =>
      (fixture.nativeElement as HTMLElement).querySelector('.hero-summary-card')!.textContent!.replace(/\s+/g, ' ');

    const totals = (counts: { created: number; inTransit: number; delivered: number }) =>
      jest.spyOn(customerService, 'getParcelCounts').mockReturnValue(of(counts));

    it('shows 0 and the "no active shipments" message when every parcel is cancelled or delivered', () => {
      totals({ created: 0, inTransit: 0, delivered: 1 });
      component.loadParcelCounts();
      fixture.detectChanges();

      expect(component.activeDeliveriesCount()).toBe(0);
      expect(summaryText()).toContain('0 in delivery');
      expect(summaryText()).toContain('No active shipments');
    });

    it('shows 0 when the customer has no parcels at all', () => {
      totals({ created: 0, inTransit: 0, delivered: 0 });
      component.loadParcelCounts();
      expect(component.activeDeliveriesCount()).toBe(0);
    });

    it('counts only parcels that are still moving', () => {
      totals({ created: 1, inTransit: 3, delivered: 1 });
      component.loadParcelCounts();
      expect(component.activeDeliveriesCount()).toBe(4);
    });

    it('shows Created, In transit and Delivered totals', () => {
      totals({ created: 2, inTransit: 5, delivered: 12 });
      component.loadParcelCounts();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('#count-created')!.textContent!.trim()).toBe('2');
      expect(root.querySelector('#count-in-transit')!.textContent!.trim()).toBe('5');
      expect(root.querySelector('#count-delivered')!.textContent!.trim()).toBe('12');
      expect(summaryText()).toContain('7 in delivery');
    });

    it('does not change with the table page or status filter shown below', () => {
      totals({ created: 2, inTransit: 5, delivered: 12 });
      component.loadParcelCounts();

      component.parcels.set([{ ...mockCreatedParcel, id: 'only-one', status: 'DELIVERED' }]);
      component.selectedStatusFilter.set('DELIVERED');

      expect(component.activeDeliveriesCount()).toBe(7);
    });

    it('loads the totals on start and refreshes them after a cancellation', () => {
      const getCounts = totals({ created: 1, inTransit: 0, delivered: 0 });
      component.ngOnInit();
      expect(getCounts).toHaveBeenCalledTimes(1);

      jest.spyOn(customerService, 'cancelParcel').mockReturnValue(of({ ...mockCreatedParcel, status: 'CANCELLED' }));
      component.cancelParcel(mockCreatedParcel.id);

      expect(getCounts).toHaveBeenCalledTimes(2);
    });
  });

  it('logo keeps the customer signed in and returns to My Deliveries', () => {
    component.activeTab.set('settings');
    fixture.detectChanges();
    const logo = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('#customer-home-link')!;

    expect(logo.getAttribute('href')).toBe('/customer');
    logo.click();

    expect(component.activeTab()).toBe('deliveries');
  });

  describe('profile menu', () => {
    const el = () => fixture.nativeElement as HTMLElement;

    it('clicking the name shows no dropdown menu', () => {
      fixture.detectChanges();
      const badge = el().querySelector<HTMLElement>('#profile-badge')!;
      expect(badge.textContent).toContain(component.customerName());

      badge.click();
      fixture.detectChanges();

      expect(el().querySelector('[role="menu"]')).toBeNull();
      expect(component.activeTab()).not.toBe('settings');
      expect(el().querySelector('#logout-confirm-modal')).toBeNull();
    });

    it('sidebar Settings opens the settings profile form', () => {
      fixture.detectChanges();

      el().querySelector<HTMLButtonElement>('#nav-settings-btn')!.click();
      fixture.detectChanges();

      expect(component.activeTab()).toBe('settings');
      expect(el().querySelector('#settings-panel')).not.toBeNull();
      expect(el().querySelector('#settings-profile-form')).not.toBeNull();
    });

    it('Security section changes the password inside the portal', () => {
      component.activeTab.set('settings');
      fixture.detectChanges();

      el().querySelector<HTMLButtonElement>('#settings-nav-security')!.click();
      fixture.detectChanges();

      expect(el().querySelector('#settings-profile-form')).toBeNull();
      expect(el().querySelector('#change-password')).not.toBeNull();
      expect(el().querySelector('a[href="/forgot-password"]')).toBeNull();
    });

    it('Manage address book in settings switches to the address book', () => {
      component.activeTab.set('settings');
      fixture.detectChanges();
      el().querySelector<HTMLButtonElement>('#settings-nav-addresses')!.click();
      fixture.detectChanges();

      el().querySelector<HTMLButtonElement>('#settings-addresses-btn')!.click();

      expect(component.activeTab()).toBe('addresses');
    });

    it('profile fields are read-only until Edit profile is clicked', () => {
      component.openSettings();
      fixture.detectChanges();
      const nameInput = () => el().querySelector<HTMLInputElement>('#edit-profile-fullname')!;

      expect(nameInput().readOnly).toBe(true);
      expect(el().querySelector('#save-profile-btn')).toBeNull();

      el().querySelector<HTMLButtonElement>('#customer-edit-profile-btn')!.click();
      fixture.detectChanges();

      expect(nameInput().readOnly).toBe(false);
      expect(el().querySelector('#save-profile-btn')).not.toBeNull();
      expect(el().querySelector('#customer-edit-profile-btn')).toBeNull();
    });

    it('Cancel discards unsaved profile edits and locks the form again', () => {
      component.openSettings();
      const savedName = component.editProfileFullName;
      fixture.detectChanges();
      el().querySelector<HTMLButtonElement>('#customer-edit-profile-btn')!.click();
      fixture.detectChanges();

      component.editProfileFullName = 'Someone Else';
      el().querySelector<HTMLButtonElement>('#cancel-profile-btn')!.click();
      fixture.detectChanges();

      expect(component.editProfileFullName).toBe(savedName);
      expect(el().querySelector<HTMLInputElement>('#edit-profile-fullname')!.readOnly).toBe(true);
    });

    it('sidebar Settings button opens the settings panel', () => {
      fixture.detectChanges();
      el().querySelector<HTMLButtonElement>('#nav-settings-btn')!.click();
      fixture.detectChanges();

      expect(component.activeTab()).toBe('settings');
      expect(el().querySelector('#settings-panel')).not.toBeNull();
      expect(el().querySelector('#nav-settings-btn')!.classList).toContain('rail-active');
    });

    it('settings menu no longer has a Sign out section', () => {
      component.openSettings();
      fixture.detectChanges();
      expect(el().querySelector('#settings-nav-session')).toBeNull();
      expect(el().querySelector('#settings-logout-btn')).toBeNull();
    });

    it('search box shows a clear button only while a query is typed', () => {
      fixture.detectChanges();
      expect(el().querySelector('#customer-search-clear')).toBeNull();

      component.searchQuery.set('SD-2026');
      fixture.detectChanges();
      el().querySelector<HTMLButtonElement>('#customer-search-clear')!.click();
      fixture.detectChanges();

      expect(component.searchQuery()).toBe('');
      expect(el().querySelector('#customer-search-clear')).toBeNull();
    });

    it('top bar shows the customer name and initials without a "Signed in as" caption', () => {
      fixture.detectChanges();
      const badge = el().querySelector<HTMLElement>('#profile-badge')!;

      expect(badge.textContent).not.toContain('Signed in as');
      expect(el().querySelector('#profile-badge-name')!.textContent!.trim()).toBe(component.customerName() || 'Customer');
    });

    it('shows the notification bell in the top bar, not the sidebar', () => {
      fixture.detectChanges();

      expect(el().querySelector('#topbar-notifications app-notification-bell')).not.toBeNull();
      expect(el().querySelector('#customer-sidebar app-notification-bell')).toBeNull();
    });

    it('sidebar footer holds Settings and Log out, and is not hidden on mobile', () => {
      fixture.detectChanges();
      const footer = el().querySelector<HTMLElement>('#customer-sidebar-footer')!;

      expect(footer.classList).not.toContain('hidden');
      expect(footer.querySelector('#nav-settings-btn')).not.toBeNull();
      expect(footer.querySelector('#sidebar-logout-btn')).not.toBeNull();
    });

    it('expands the sidebar on pointer enter and collapses it on pointer leave', () => {
      const sidebar = el().querySelector<HTMLElement>('#customer-sidebar')!;

      sidebar.dispatchEvent(new Event('pointerenter'));
      fixture.detectChanges();
      expect(sidebar.classList).toContain('sidebar-expanded');

      sidebar.dispatchEvent(new Event('pointerleave'));
      fixture.detectChanges();
      expect(sidebar.classList).not.toContain('sidebar-expanded');
    });

    it('skips the initial width transition when restoring an expanded sidebar', fakeAsync(() => {
      TestBed.inject(CustomerSidebarExpansionState).expanded.set(true);
      fixture.destroy();
      fixture = TestBed.createComponent(CustomerComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const sidebar = el().querySelector<HTMLElement>('#customer-sidebar')!;
      expect(sidebar.classList).toContain('sidebar-expanded');
      expect(sidebar.classList).toContain('sidebar-initializing');

      tick();
      fixture.detectChanges();
      expect(sidebar.classList).not.toContain('sidebar-initializing');
    }));

    it('sidebar Log out asks for confirmation before signing out', () => {
      fixture.detectChanges();
      const signOut = jest.spyOn(component, 'signOut');

      el().querySelector<HTMLButtonElement>('#sidebar-logout-btn')!.click();
      fixture.detectChanges();

      expect(signOut).not.toHaveBeenCalled();
      expect(el().querySelector('#logout-confirm-modal')).not.toBeNull();

      el().querySelector<HTMLButtonElement>('#logout-confirm-btn')!.click();
      fixture.detectChanges();

      expect(signOut).toHaveBeenCalled();
      expect(el().querySelector('#logout-confirm-modal')).toBeNull();
    });

    it('cancelling the logout confirmation keeps the customer signed in', () => {
      fixture.detectChanges();
      const signOut = jest.spyOn(component, 'signOut');

      el().querySelector<HTMLButtonElement>('#sidebar-logout-btn')!.click();
      fixture.detectChanges();
      el().querySelector<HTMLButtonElement>('#logout-cancel-btn')!.click();
      fixture.detectChanges();

      expect(signOut).not.toHaveBeenCalled();
      expect(el().querySelector('#logout-confirm-modal')).toBeNull();
    });

    it('opens the new delivery wizard when navigated with ?tab=wizard', async () => {
      await TestBed.inject(Router).navigateByUrl('/customer?tab=wizard');
      const wizardFixture = TestBed.createComponent(CustomerComponent);
      wizardFixture.componentInstance.ngOnInit();
      expect(wizardFixture.componentInstance.activeTab()).toBe('wizard');
    });

    it('opens the settings tab when navigated with ?tab=settings', async () => {
      const router = TestBed.inject(Router);
      await router.navigateByUrl('/customer?tab=settings');
      const settingsFixture = TestBed.createComponent(CustomerComponent);
      settingsFixture.componentInstance.ngOnInit();
      expect(settingsFixture.componentInstance.activeTab()).toBe('settings');
    });
  });
});
