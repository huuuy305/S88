import React from 'react';
import { Link } from 'react-router-dom';
import Footer from '../../../layout/Footer/Footer';

const DefaultFooter = () => {
	return (
		<Footer>
			<div className='container-fluid'>
				<div className='row align-items-center'>
					<div className='col'>
						<span className='fw-light text-muted'>
							© {Math.max(2027, new Date().getFullYear())}{' '}
							<strong className='text-primary'>S88 Social Media</strong> — Hệ sinh
							thái Tăng Tương Tác MXH & Kho Tài Nguyên Số tự động 24/7.
						</span>
					</div>
					<div className='col-auto d-flex gap-3'>
						{/* [TẠM ẨN - Mở comment khi bật lại trang Bảng giá tách riêng & Tài liệu API V2]
						<Link to='/services' className='text-decoration-none text-muted small'>
							Bảng giá
						</Link>
						<Link to='/api-docs' className='text-decoration-none text-muted small'>
							API V2
						</Link>
						*/}
						<Link to='/resources' className='text-decoration-none text-muted small'>
							Kho Tài Nguyên
						</Link>
						<Link to='/tickets' className='text-decoration-none text-muted small'>
							Hỗ trợ & Bảo hành
						</Link>
					</div>
				</div>
			</div>
		</Footer>
	);
};

export default DefaultFooter;
