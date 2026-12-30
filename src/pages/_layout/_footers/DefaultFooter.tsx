import React from 'react';
import { Link } from 'react-router-dom';
import Footer from '../../../layout/Footer/Footer';

const DefaultFooter = () => {
	return (
		<Footer>
			<div className='container-fluid'>
				<div className='row align-items-center'>
					<div className='col'>
						<span className='fw-light text-muted' style={{ fontSize: '0.76rem' }}>
							© {Math.max(2027, new Date().getFullYear())}{' '}
							<strong className='text-primary'>S88 Social Media</strong> - Dịch vụ
							MXH, Kho Tài Nguyên &amp; Phần mềm AI.
						</span>
					</div>
					<div className='col-auto d-flex gap-3'>
						<Link to='/resources' className='text-decoration-none text-muted small'>
							Kho Tài Nguyên
						</Link>
						<Link to='/software' className='text-decoration-none text-muted small'>
							Phần mềm &amp; AI
						</Link>
						<Link to='/tickets' className='text-decoration-none text-muted small'>
							Hỗ trợ &amp; Bảo hành
						</Link>
					</div>
				</div>
			</div>
		</Footer>
	);
};

export default DefaultFooter;
