/*
  # Initial Database Schema Setup
  This migration creates the necessary tables for the water supply management system.

  ## Query Description:
  Creates tables for clients, drivers, tanker_sizes, entries, payments, and invoice_settings.
  Enables RLS and adds policies for anonymous access since the app currently operates without user authentication.
  
  ## Metadata:
  - Schema-Category: "Structural"
  - Impact-Level: "High"
  - Requires-Backup: false
  - Reversible: true
  
  ## Structure Details:
  - clients: Stores customer details
  - drivers: Stores driver details linked to clients
  - tanker_sizes: Stores available tanker capacities and default prices
  - entries: Stores delivery trip records
  - payments: Stores payment records
  - invoice_settings: Stores global invoice configuration
  
  ## Security Implications:
  - RLS Status: Enabled
  - Policy Changes: Added anonymous access policies for all tables
  - Auth Requirements: None
*/

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  email TEXT,
  address TEXT,
  invoice_frequency TEXT NOT NULL DEFAULT 'Monthly',
  custom_pricing JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS drivers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tanker_sizes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  date TIMESTAMPTZ NOT NULL,
  client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
  driver_id TEXT REFERENCES drivers(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  price NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  date TIMESTAMPTZ NOT NULL,
  client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  mode TEXT NOT NULL,
  cheque_number TEXT,
  cheque_date TEXT,
  receiver_name TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoice_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  company_name TEXT NOT NULL,
  company_address TEXT NOT NULL,
  tax_id TEXT,
  footer_note TEXT,
  terms TEXT,
  invoice_day INTEGER DEFAULT 1,
  auto_email BOOLEAN DEFAULT false,
  cc_emails TEXT,
  last_auto_invoice_date TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Insert default invoice settings
INSERT INTO invoice_settings (id, company_name, company_address, footer_note, terms, invoice_day, auto_email, cc_emails)
VALUES (
  1, 
  'KeiYaShiv Water Supply', 
  '123, Water Works Road, City - 380001', 
  'Thank you for your business!', 
  'Payment due within 7 days of invoice date.', 
  1, 
  true, 
  ''
) ON CONFLICT (id) DO NOTHING;

-- Insert default tanker sizes
INSERT INTO tanker_sizes (id, name, price) VALUES 
  ('t1', '5000L', 150),
  ('t2', '30000L', 750)
ON CONFLICT (id) DO NOTHING;

-- Enable RLS
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE tanker_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_settings ENABLE ROW LEVEL SECURITY;

-- Create policies for anonymous access (since app uses anon key without auth)
CREATE POLICY "Allow anonymous read access on clients" ON clients FOR SELECT TO anon USING (true);
CREATE POLICY "Allow anonymous insert access on clients" ON clients FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow anonymous update access on clients" ON clients FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow anonymous delete access on clients" ON clients FOR DELETE TO anon USING (true);

CREATE POLICY "Allow anonymous read access on drivers" ON drivers FOR SELECT TO anon USING (true);
CREATE POLICY "Allow anonymous insert access on drivers" ON drivers FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow anonymous update access on drivers" ON drivers FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow anonymous delete access on drivers" ON drivers FOR DELETE TO anon USING (true);

CREATE POLICY "Allow anonymous read access on tanker_sizes" ON tanker_sizes FOR SELECT TO anon USING (true);
CREATE POLICY "Allow anonymous insert access on tanker_sizes" ON tanker_sizes FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow anonymous update access on tanker_sizes" ON tanker_sizes FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow anonymous delete access on tanker_sizes" ON tanker_sizes FOR DELETE TO anon USING (true);

CREATE POLICY "Allow anonymous read access on entries" ON entries FOR SELECT TO anon USING (true);
CREATE POLICY "Allow anonymous insert access on entries" ON entries FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow anonymous update access on entries" ON entries FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow anonymous delete access on entries" ON entries FOR DELETE TO anon USING (true);

CREATE POLICY "Allow anonymous read access on payments" ON payments FOR SELECT TO anon USING (true);
CREATE POLICY "Allow anonymous insert access on payments" ON payments FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow anonymous update access on payments" ON payments FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow anonymous delete access on payments" ON payments FOR DELETE TO anon USING (true);

CREATE POLICY "Allow anonymous read access on invoice_settings" ON invoice_settings FOR SELECT TO anon USING (true);
CREATE POLICY "Allow anonymous insert access on invoice_settings" ON invoice_settings FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Allow anonymous update access on invoice_settings" ON invoice_settings FOR UPDATE TO anon USING (true);
CREATE POLICY "Allow anonymous delete access on invoice_settings" ON invoice_settings FOR DELETE TO anon USING (true);
